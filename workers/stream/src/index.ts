/**
 * Cloudflare Worker `hone-stream`: cửa duy nhất tới bucket R2 private `hone-media-premium`.
 * Chỉ phục vụ file nhạc khi URL mang token (?e=<exp>&s=<sig>) do /api/stream/[id] ký (HMAC dùng chung với app: src/use-cases/stream-token.ts).
 * `handleRequest(request, env)` là hàm thuần của (request, env) nên test được bằng env.BUCKET giả trong bộ nhớ (scripts/test-stream-worker.mjs).
 * Không log gì (URL chứa token).
 */
import { STREAM_EXP_PARAM, STREAM_SIG_PARAM, verifyStreamToken, isValidSigningSecret } from "../../../src/use-cases/stream-token.ts";
import { PREMIUM_STREAM_KEY_RE } from "../../../src/use-cases/track-key-access.ts";

// Kiểu tối thiểu của R2 (không cài @cloudflare/workers-types để không đụng package.json); R2Bucket thật khớp cấu trúc này.
export type R2RangeLike = { offset?: number; length?: number; suffix?: number };
export interface R2ObjectLike { size: number; httpEtag: string; httpMetadata?: { contentType?: string } }
export interface R2ObjectBodyLike extends R2ObjectLike { body: ReadableStream }
export interface BucketLike {
  head(key: string): Promise<R2ObjectLike | null>;
  get(key: string, options?: { range?: R2RangeLike }): Promise<R2ObjectBodyLike | null>;
}
export interface Env {
  BUCKET: BucketLike;
  /** Secret: trùng STREAM_SIGNING_KEY của app. */
  STREAM_SIGNING_KEY: string;
  /** Danh sách origin được phép (CORS), phân tách bằng dấu phẩy. */
  ALLOWED_ORIGINS: string;
}

const CONTENT_TYPES: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4" };

const allowedOrigin = (request: Request, env: Env): string | null => {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  const list = (env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return list.includes(origin) ? origin : null;
};

/** Header chung cho MỌI response: không cache, CORS theo allow-list (+ Vary: Origin vì kết quả đổi theo origin). */
const baseHeaders = (request: Request, env: Env): Headers => {
  const h = new Headers({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "cross-origin", // trang bật COEP vẫn nhúng được <audio>
    Vary: "Origin",
  });
  const origin = allowedOrigin(request, env);
  if (origin) {
    h.set("Access-Control-Allow-Origin", origin);
    h.set("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges, Content-Length");
  }
  return h;
};

const fail = (request: Request, env: Env, status: number, error: string, extra?: Record<string, string>) => {
  const h = baseHeaders(request, env);
  h.set("Content-Type", "application/json");
  for (const [k, v] of Object.entries(extra ?? {})) h.set(k, v);
  return new Response(JSON.stringify({ error }), { status, headers: h });
};

export type ParsedRange = { kind: "none" } | { kind: "unsatisfiable" } | { kind: "range"; start: number; end: number };

/**
 * Range: bytes=… (một khoảng) → [start, end] đã kẹp theo size. Cú pháp sai / nhiều khoảng / đơn vị lạ → bỏ qua Range, trả cả file (RFC 9110 cho phép).
 * Khoảng không thoả (start ≥ size, suffix 0) → 416.
 */
export function parseRange(header: string | null, size: number): ParsedRange {
  if (!header) return { kind: "none" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return { kind: "none" };
  const [a, b] = [m[1], m[2]];
  if (a === "") {
    const n = Number(b); // "-N": N byte cuối
    if (!Number.isSafeInteger(n) || n === 0 || size === 0) return { kind: "unsatisfiable" };
    return { kind: "range", start: Math.max(0, size - n), end: size - 1 };
  }
  const start = Number(a);
  const end = b === "" ? Infinity : Number(b);
  if (!Number.isSafeInteger(start) || (b !== "" && !Number.isSafeInteger(end)) || end < start) return { kind: "none" };
  if (start >= size) return { kind: "unsatisfiable" };
  return { kind: "range", start, end: Math.min(end, size - 1) };
}

/** `nowMs` truyền vào để test hạn token. */
export async function handleRequest(request: Request, env: Env, nowMs: number = Date.now()): Promise<Response> {
  const url = new URL(request.url);

  if (request.method === "OPTIONS") {
    const origin = allowedOrigin(request, env);
    if (request.headers.get("Origin") && !origin) return fail(request, env, 403, "origin_not_allowed");
    const h = baseHeaders(request, env);
    h.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
    h.set("Access-Control-Allow-Headers", "Range, If-Range");
    h.set("Access-Control-Max-Age", "86400");
    return new Response(null, { status: 204, headers: h });
  }
  if (request.method !== "GET" && request.method !== "HEAD") return fail(request, env, 405, "method_not_allowed", { Allow: "GET, HEAD, OPTIONS" });

  let key: string;
  try { key = decodeURIComponent(url.pathname.slice(1)); } catch { return fail(request, env, 404, "not_found"); }
  // Mẫu key chặt: không ".." / đoạn thừa / key bucket khác; không file nào có thể tồn tại ngoài mẫu nên 404 không lộ gì.
  if (!PREMIUM_STREAM_KEY_RE.test(key)) return fail(request, env, 404, "not_found");

  // Kiểm token TRƯỚC khi hỏi bucket: không token thì không dò được key nào có tồn tại.
  const secret = env.STREAM_SIGNING_KEY;
  if (!isValidSigningSecret(secret)) return fail(request, env, 500, "server_misconfigured");
  const ok = await verifyStreamToken(secret, key, url.searchParams.get(STREAM_EXP_PARAM), url.searchParams.get(STREAM_SIG_PARAM), Math.floor(nowMs / 1000));
  if (!ok) return fail(request, env, 403, "forbidden");

  const meta = await env.BUCKET.head(key);
  if (!meta) return fail(request, env, 404, "not_found");

  // Tự parse Range (thay vì range: request.headers) để biết chắc Content-Range / 416, không phụ thuộc chi tiết `object.range` của R2.
  // If-Range không khớp ETag → bỏ Range, trả cả file. File bất biến (key có uuid riêng mỗi lần upload) nên head + get nhất quán.
  const ifRange = request.headers.get("If-Range");
  const range = ifRange && ifRange !== meta.httpEtag ? ({ kind: "none" } as const) : parseRange(request.headers.get("Range"), meta.size);
  if (range.kind === "unsatisfiable") return fail(request, env, 416, "range_not_satisfiable", { "Content-Range": `bytes */${meta.size}`, "Accept-Ranges": "bytes" });

  const h = baseHeaders(request, env);
  h.set("Accept-Ranges", "bytes");
  h.set("ETag", meta.httpEtag);
  h.set("Content-Type", meta.httpMetadata?.contentType || CONTENT_TYPES[key.slice(key.lastIndexOf(".") + 1)] || "application/octet-stream");

  const [status, length] = range.kind === "range" ? [206, range.end - range.start + 1] : [200, meta.size];
  if (range.kind === "range") h.set("Content-Range", `bytes ${range.start}-${range.end}/${meta.size}`);
  h.set("Content-Length", String(length));
  if (request.method === "HEAD") return new Response(null, { status, headers: h });

  // size 0: không có gì để đọc (R2 không nhận range trên file rỗng)
  if (length === 0) return new Response(null, { status, headers: h });
  const obj = await env.BUCKET.get(key, range.kind === "range" ? { range: { offset: range.start, length } } : undefined);
  if (!obj) return fail(request, env, 404, "not_found"); // bị xoá giữa head và get
  return new Response(obj.body, { status, headers: h });
}

const worker = {
  fetch: (request: Request, env: Env): Promise<Response> => handleRequest(request, env),
};
export default worker;
