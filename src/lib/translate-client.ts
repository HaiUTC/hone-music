import type { Lang } from "@/use-cases/translate-lyrics-input";

/** Gọi `POST /api/lyrics/translate` và gom lỗi thành vài loại dễ xử lý. Không ném lỗi. `lines[i]` là bản dịch của dòng i của lyrics đã tách bằng `lyricsLines`. */
export type TranslateClientResult =
  | { ok: true; lines: string[]; cached: boolean }
  | { ok: false; reason: "premium" | "signin" | "no_lyrics" | "failed"; message: string };

const MESSAGES = {
  premium: "Translation is for Premium members.",
  signin: "Please sign in again.",
  no_lyrics: "This song has no lyrics to translate.",
  failed: "Couldn't translate the lyrics. Please try again.",
} as const;

export async function fetchTranslation(trackId: string, lang: Lang, f: typeof fetch = fetch, signal?: AbortSignal): Promise<TranslateClientResult> {
  let res: Response;
  try { res = await f("/api/lyrics/translate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ trackId, lang }), cache: "no-store", signal }); }
  catch { return { ok: false, reason: "failed", message: MESSAGES.failed }; }
  if (res.status === 401) return { ok: false, reason: "signin", message: MESSAGES.signin };
  if (res.status === 403) return { ok: false, reason: "premium", message: MESSAGES.premium };
  if (res.status === 404 || res.status === 422) return { ok: false, reason: "no_lyrics", message: MESSAGES.no_lyrics };
  if (!res.ok) return { ok: false, reason: "failed", message: MESSAGES.failed };
  const data = await res.json().catch(() => undefined); // proxy chuyển hướng người chưa đăng nhập về trang chủ (HTML) → không phải JSON
  if (data === undefined) return { ok: false, reason: "signin", message: MESSAGES.signin };
  const lines = (data as { lines?: unknown })?.lines;
  if (!Array.isArray(lines) || lines.some((l) => typeof l !== "string")) return { ok: false, reason: "failed", message: MESSAGES.failed }; // không bao giờ hiện bản dịch hỏng
  return { ok: true, lines: lines as string[], cached: (data as { cached?: unknown }).cached === true };
}
