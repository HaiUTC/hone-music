import "server-only";
import { EMBED_DIM } from "@/use-cases/ai-constants";
import { parseJsonLoose } from "@/use-cases/ai-json";

/**
 * Client AI (embedding + chat) cho gateway tương thích OpenAI. Bốn biến môi trường: AI_BASE_URL · AI_API_KEY · AI_EMBED_MODEL · AI_CHAT_MODEL.
 * Chỉ dùng `fetch` (không SDK). Key chỉ ở server. KHÔNG log key, KHÔNG log nội dung gửi đi (lyric), KHÔNG đưa nội dung phản hồi vào message lỗi.
 * Giao thức khác → sửa file này.
 */

export type AiErrorKind = "not_configured" | "rate_limited" | "timeout" | "bad_response" | "bad_request" | "upstream";

export class AiError extends Error {
  kind: AiErrorKind;
  status?: number;
  /** Chi tiết lỗi 4xx của nhà cung cấp, chỉ để code trong file này quyết định thử lại; đừng log. */
  detail?: string;
  constructor(kind: AiErrorKind, message: string, status?: number, detail?: string) {
    super(message);
    this.name = "AiError";
    this.kind = kind;
    this.status = status;
    this.detail = detail;
  }
}

/** Chỉnh được trong test (mock fetch cho nhanh) — production dùng nguyên giá trị mặc định. */
export const aiTuning = { embedTimeoutMs: 15_000, chatTimeoutMs: 40_000, maxRetries: 2, backoffMs: 500, maxRetryAfterMs: 5_000, embedBatch: 32 };

const cfg = () => ({
  base: process.env.AI_BASE_URL?.trim() ?? "",
  key: process.env.AI_API_KEY?.trim() ?? "",
  embedModel: process.env.AI_EMBED_MODEL?.trim() ?? "",
  chatModel: process.env.AI_CHAT_MODEL?.trim() ?? "",
});

/** Đủ cả 4 biến. False → mọi chỗ dùng AI phải rơi về cách không-AI, không báo lỗi. */
export const aiConfigured = () => Object.values(cfg()).every(Boolean);
export const aiModels = () => ({ embed: cfg().embedModel, chat: cfg().chatModel });

/** Base có hoặc không có `/v1` cuối, có hoặc không có `/` cuối → luôn ra `<gốc>/v1/<path>`. */
export const aiUrl = (base: string, path: "embeddings" | "chat/completions") =>
  `${base.trim().replace(/\/+$/, "").replace(/\/v1$/i, "")}/v1/${path}`;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const isAbort = (e: unknown) => e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError");

/** Lấy `error.message` (đã cắt) từ thân lỗi JSON của nhà cung cấp; chỉ dùng nội bộ để nhận dạng tham số bị từ chối. */
function errorDetail(text: string): string {
  try {
    const m = (JSON.parse(text) as { error?: { message?: unknown } | string })?.error;
    const msg = typeof m === "string" ? m : typeof m?.message === "string" ? m.message : "";
    return msg.slice(0, 300);
  } catch { return ""; }
}

type PostOpts = { timeoutMs: number; maxRetries: number };

/** POST JSON, timeout bằng AbortController (gồm cả lúc đọc thân), thử lại có backoff chỉ với 429 / 5xx / lỗi mạng. */
async function post(path: "embeddings" | "chat/completions", body: unknown, { timeoutMs, maxRetries }: PostOpts): Promise<unknown> {
  const c = cfg();
  if (!c.base || !c.key) throw new AiError("not_configured", "AI is not configured");
  const url = aiUrl(c.base, path);
  for (let attempt = 0; ; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    let wait = aiTuning.backoffMs * 2 ** attempt;
    let failure: AiError;
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.key}` }, body: JSON.stringify(body), signal: ctl.signal });
      const text = await res.text();
      if (res.ok) {
        try { return JSON.parse(text); } catch { throw new AiError("bad_response", "AI returned a non-JSON response", res.status); }
      }
      if (res.status === 429) {
        const ra = Number(res.headers.get("retry-after"));
        if (Number.isFinite(ra) && ra > 0) wait = Math.min(ra * 1000, aiTuning.maxRetryAfterMs);
        failure = new AiError("rate_limited", "AI provider rate limit (429)", 429);
      } else if (res.status >= 500) failure = new AiError("upstream", `AI provider error (${res.status})`, res.status);
      else throw new AiError("bad_request", `AI request rejected (${res.status})`, res.status, errorDetail(text));
    } catch (e) {
      if (e instanceof AiError && (e.kind === "bad_response" || e.kind === "bad_request")) throw e;
      if (isAbort(e)) throw new AiError("timeout", `AI request timed out after ${timeoutMs}ms`);
      failure = new AiError("upstream", "AI network error");
    } finally {
      clearTimeout(timer);
    }
    if (attempt >= maxRetries) throw failure;
    await sleep(wait);
  }
}

// ───────── embedding ─────────
const noDimensions = new Set<string>(); // gateway từ chối `dimensions` → nhớ để khỏi thử lại
const supportsDimensions = (model: string) => /text-embedding-3/i.test(model) && !noDimensions.has(model);

export type EmbedOpts = { timeoutMs?: number; maxRetries?: number };

/**
 * Embedding cho nhiều văn bản. Tự chia lô, giữ nguyên thứ tự đầu vào (sắp theo `index` của phản hồi), kiểm đủ số vector và đúng EMBED_DIM.
 * Model `text-embedding-3-*` gửi thêm `dimensions: 1536`; gateway từ chối tham số này thì gửi lại không có nó (small mặc định đã là 1536).
 */
export async function embed(texts: string[], opts: EmbedOpts = {}): Promise<number[][]> {
  const { embedModel: model } = cfg();
  if (!aiConfigured()) throw new AiError("not_configured", "AI is not configured");
  if (!texts.length) return [];
  const input = texts.map((t) => t.trim());
  if (input.some((t) => !t)) throw new AiError("bad_request", "Cannot embed empty text");
  const popts: PostOpts = { timeoutMs: opts.timeoutMs ?? aiTuning.embedTimeoutMs, maxRetries: opts.maxRetries ?? aiTuning.maxRetries };

  const out: number[][] = [];
  for (let i = 0; i < input.length; i += aiTuning.embedBatch) {
    const batch = input.slice(i, i + aiTuning.embedBatch);
    const send = (withDims: boolean) => post("embeddings", { model, input: batch, ...(withDims ? { dimensions: EMBED_DIM } : {}) }, popts);
    let json: unknown;
    if (supportsDimensions(model)) {
      try { json = await send(true); } catch (e) {
        if (!(e instanceof AiError && e.kind === "bad_request" && /dimension/i.test(e.detail ?? ""))) throw e;
        noDimensions.add(model);
        json = await send(false);
      }
    } else json = await send(false);
    out.push(...parseEmbeddings(json, batch.length));
  }
  return out;
}

function parseEmbeddings(json: unknown, expected: number): number[][] {
  const data = (json as { data?: unknown })?.data;
  if (!Array.isArray(data) || data.length !== expected) throw new AiError("bad_response", `AI returned ${Array.isArray(data) ? data.length : 0} embeddings for ${expected} inputs`);
  const rows = data.map((d, pos) => ({ index: typeof (d as { index?: unknown })?.index === "number" ? (d as { index: number }).index : pos, v: (d as { embedding?: unknown })?.embedding }));
  rows.sort((a, b) => a.index - b.index);
  rows.forEach((r, i) => { if (r.index !== i) throw new AiError("bad_response", "AI returned embeddings with unexpected indexes"); });
  return rows.map((r) => {
    if (!Array.isArray(r.v) || r.v.some((x) => typeof x !== "number")) throw new AiError("bad_response", "AI returned a malformed embedding");
    if (r.v.length !== EMBED_DIM) throw new AiError("bad_response", `Embedding has ${r.v.length} dimensions but the database expects ${EMBED_DIM}; check AI_EMBED_MODEL`);
    return r.v as number[];
  });
}

// ───────── chat ─────────
export type ChatOpts = { system: string; user: string; maxTokens?: number };

/** Nội dung trả lời (chuỗi). Không gửi `temperature` / `response_format` (model suy luận không nhận). `maxTokens` rộng vì token suy luận ẩn cũng bị tính. */
export async function chat({ system, user, maxTokens = 2000 }: ChatOpts, opts: { timeoutMs?: number; maxRetries?: number } = {}): Promise<string> {
  const { chatModel: model } = cfg();
  if (!aiConfigured()) throw new AiError("not_configured", "AI is not configured");
  const popts: PostOpts = { timeoutMs: opts.timeoutMs ?? aiTuning.chatTimeoutMs, maxRetries: opts.maxRetries ?? aiTuning.maxRetries };
  const messages = [{ role: "system", content: system }, { role: "user", content: user }];
  let json: unknown;
  try {
    json = await post("chat/completions", { model, messages, max_tokens: maxTokens }, popts);
  } catch (e) {
    // model mới đòi `max_completion_tokens` thay cho `max_tokens`
    if (!(e instanceof AiError && e.kind === "bad_request" && /max_completion_tokens/i.test(e.detail ?? ""))) throw e;
    json = await post("chat/completions", { model, messages, max_completion_tokens: maxTokens }, popts);
  }
  const content = (json as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message?.content;
  const text = typeof content === "string" ? content
    : Array.isArray(content) ? content.map((p) => (typeof p === "string" ? p : typeof (p as { text?: unknown })?.text === "string" ? (p as { text: string }).text : "")).join("")
    : "";
  if (!text.trim()) throw new AiError("bad_response", "AI returned an empty answer");
  return text;
}

/**
 * Chat ép trả JSON bằng prompt (không dùng response_format): parse chịu lỗi + `validate` (trả null = rác). Rác → hỏi lại đúng 1 lần.
 * Vẫn hỏng → AiError bad_response.
 */
export async function chatJson<T>(opts: ChatOpts, validate: (raw: unknown) => T | null, callOpts: { timeoutMs?: number; maxRetries?: number } = {}): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await chat(attempt ? { ...opts, user: `${opts.user}\n\nReply with ONLY the JSON object, no other text.` } : opts, callOpts);
    const parsed = parseJsonLoose(text);
    if (parsed.ok) {
      const v = validate(parsed.value);
      if (v !== null) return v;
    }
  }
  throw new AiError("bad_response", "AI did not return valid JSON");
}
