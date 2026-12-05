/** Kiểm tra input của các API hàng đợi thông minh. Thuần logic. */
import { MOOD_VOCAB, QUERY_MAX_CHARS, type Mood } from "../ai-constants";
import { parseIds } from "../parse-ids";

export const QUEUE_LIMITS = { similarMax: 20, similarDefault: 10, moodMax: 30, moodDefault: 20, seedMax: 4, excludeMax: 50 } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const clampInt = (v: unknown, lo: number, hi: number, dflt: number): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.floor(n))) : dflt;
};

export type SimilarQuery = { track: string; seed: string[]; exclude: string[]; limit: number };

/** `?track=<id>&seed=<csv>&exclude=<csv>&limit=<n>`. Thiếu / sai `track` → lỗi; `seed` / `exclude` lọc id hợp lệ (seed ≤ 4, không chứa chính `track`); limit kẹp 1–20. */
export function parseSimilarQuery(p: { get(name: string): string | null }): { error: string } | { value: SimilarQuery } {
  const track = p.get("track")?.trim() ?? "";
  if (!UUID.test(track)) return { error: "Invalid track" };
  const seed = parseIds(p.get("seed")).filter((id) => id !== track).slice(0, QUEUE_LIMITS.seedMax);
  const exclude = parseIds(p.get("exclude")).slice(0, QUEUE_LIMITS.excludeMax);
  return { value: { track, seed, exclude, limit: clampInt(p.get("limit"), 1, QUEUE_LIMITS.similarMax, QUEUE_LIMITS.similarDefault) } };
}

export type MoodRequest = { kind: "mood"; mood: Mood; length: number } | { kind: "prompt"; prompt: string; length: number };

/** Body của mood queue: ĐÚNG MỘT trong `mood` (chip, thuộc từ vựng) / `prompt` (gõ tự do ≤ 200 ký tự). length kẹp 1–30, mặc định 20. */
export function parseMoodRequest(body: unknown): { error: string } | { value: MoodRequest } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Invalid request" };
  const b = body as Record<string, unknown>;
  const hasMood = b.mood !== undefined && b.mood !== null, hasPrompt = b.prompt !== undefined && b.prompt !== null;
  if (hasMood === hasPrompt) return { error: "Send either mood or prompt" };
  const length = clampInt(b.length, 1, QUEUE_LIMITS.moodMax, QUEUE_LIMITS.moodDefault);
  if (hasMood) {
    if (typeof b.mood !== "string" || !(MOOD_VOCAB as readonly string[]).includes(b.mood)) return { error: "Unknown mood" };
    return { value: { kind: "mood", mood: b.mood as Mood, length } };
  }
  if (typeof b.prompt !== "string") return { error: "Invalid prompt" };
  const prompt = b.prompt.replace(/\s+/g, " ").trim();
  if (!prompt) return { error: "Type what you want to listen to" };
  if (prompt.length > QUERY_MAX_CHARS) return { error: `Keep it under ${QUERY_MAX_CHARS} characters` };
  return { value: { kind: "prompt", prompt, length } };
}
