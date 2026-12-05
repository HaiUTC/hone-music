import type { ListTrack } from "@/domain/types";

/** Gọi API hàng đợi thông minh (`/api/queue/similar`, `/api/queue/mood`) và gom lỗi thành vài loại dễ xử lý. Không ném lỗi. */
export type QueueResult =
  | { ok: true; tracks: ListTrack[] }
  | { ok: false; reason: "premium" | "signin" | "bad_request" | "failed"; message: string };

type Fetcher = typeof fetch;
const MESSAGES = {
  premium: "This is for Premium members.",
  signin: "Please sign in again.",
  failed: "Couldn't build the queue. Please try again.",
} as const;

/** Chỉ giữ các dòng có đủ trường tối thiểu để phát (server luôn trả ListTrack; đây chỉ là lưới an toàn khi phản hồi lạ). */
function validTracks(data: unknown): ListTrack[] {
  if (!Array.isArray(data)) return [];
  return data.filter((t): t is ListTrack => !!t && typeof t === "object" && typeof t.id === "string" && typeof t.title === "string" && typeof t.src === "string" && !!t.src && typeof t.artist === "string");
}

async function run(url: string, init: RequestInit, f: Fetcher): Promise<QueueResult> {
  let res: Response;
  try { res = await f(url, { cache: "no-store", ...init }); }
  catch { return { ok: false, reason: "failed", message: MESSAGES.failed }; }
  if (res.status === 401) return { ok: false, reason: "signin", message: MESSAGES.signin };
  if (res.status === 403) return { ok: false, reason: "premium", message: MESSAGES.premium };
  if (res.status === 400) {
    const body = await res.json().catch(() => null);
    return { ok: false, reason: "bad_request", message: typeof body?.error === "string" ? body.error : "That request isn't valid." };
  }
  if (!res.ok) return { ok: false, reason: "failed", message: MESSAGES.failed };
  // proxy chuyển hướng người chưa đăng nhập về trang chủ (HTML): fetch theo redirect → 200 nhưng không phải JSON
  const data = await res.json().catch(() => undefined);
  if (data === undefined) return { ok: false, reason: "signin", message: MESSAGES.signin };
  return { ok: true, tracks: validTracks(data) };
}

/** Autoplay: bài giống bài đang nghe. `params` lấy từ `similarParams`. */
export const fetchSimilar = (params: URLSearchParams, f: Fetcher = fetch, signal?: AbortSignal) => run(`/api/queue/similar?${params}`, { signal }, f);

/** Hàng đợi theo mood: `{ mood }` (chip) hoặc `{ prompt }` (gõ tự do). */
export const fetchMood = (body: { mood: string; length?: number } | { prompt: string; length?: number }, f: Fetcher = fetch, signal?: AbortSignal) =>
  run("/api/queue/mood", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal }, f);
