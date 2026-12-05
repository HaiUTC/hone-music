/**
 * Quyết định cho GET /api/stream/[id] — hàm thuần (không đụng DB / mạng / env) để test được; route chỉ việc thực thi kết quả.
 * Thứ tự cố ý: chưa đăng nhập → bài không thấy → (premium) chưa trả tiền → key hỏng. User free không biết gì về key của bài premium.
 */
// Cố ý KHÔNG import track-key-access (import tương đối đuôi .ts làm tsc của app báo lỗi, `@/` thì Node test không resolve được):
// chỉ lặp lại tiền tố + mẫu tên file; test-authorize-stream đối chiếu với track-key-access để không lệch.
const PREMIUM_PREFIX = "premium/";
const premiumDir = (trackId: string) => `premium/tracks/${trackId}/`;
const AUDIO_FILE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:mp3|m4a)$/;

export type StreamTrack = { id: string; audio_key: string | null; access?: string | null };

export type StreamDecision =
  | { status: 401; error: "not_signed_in" }
  | { status: 404; error: "not_found" }
  | { status: 403; error: "premium_required" }
  | { status: 500; error: "invalid_track" }
  /** Bài free: 302 tới URL công khai của `audioKey` (route dùng mediaUrl) */
  | { status: 302; kind: "public"; audioKey: string }
  /** Bài premium + user có quyền: 302 tới Worker, route ký token cho `audioKey` */
  | { status: 302; kind: "signed"; audioKey: string };

/**
 * user: null = chưa đăng nhập. track: null = không đọc được (không tồn tại / RLS chặn).
 * premium: kết quả is_premium; null / undefined (không biết) coi như KHÔNG premium — fail closed.
 */
export function authorizeStream(i: { user: { id: string } | null; track: StreamTrack | null; premium: boolean | null | undefined }): StreamDecision {
  if (!i.user) return { status: 401, error: "not_signed_in" };
  const t = i.track;
  if (!t) return { status: 404, error: "not_found" };
  // thiếu cột (chưa chạy 0009) = free như default của DB; giá trị lạ → coi là dữ liệu hỏng
  const access = t.access == null || t.access === "free" ? "free" : t.access === "premium" ? "premium" : null;
  if (!access) return { status: 500, error: "invalid_track" };
  const key = t.audio_key;
  if (!key) return { status: 404, error: "not_found" };

  if (access === "free") {
    // key premium mà bài ghi free = dữ liệu lệch: không phát qua đường công khai
    if (key.startsWith(PREMIUM_PREFIX)) return { status: 500, error: "invalid_track" };
    return { status: 302, kind: "public", audioKey: key };
  }
  if (i.premium !== true) return { status: 403, error: "premium_required" };
  if (!key.startsWith(premiumDir(t.id)) || !AUDIO_FILE_RE.test(key.slice(premiumDir(t.id).length))) return { status: 500, error: "invalid_track" };
  return { status: 302, kind: "signed", audioKey: key };
}
