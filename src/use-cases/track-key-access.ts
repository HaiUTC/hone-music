/**
 * Bài free / premium được quyết định bởi TIỀN TỐ của audio_key (không import gì: dùng chung với Cloudflare Worker).
 *   free:    tracks/<trackId>/<uuid>.(mp3|m4a)          — bucket R2 public
 *   premium: premium/tracks/<trackId>/<uuid>.(mp3|m4a)  — bucket R2 private, chỉ Worker đọc được
 * `access` lưu trong DB phải khớp tiền tố: chặn "xin key free rồi lưu bài là premium" (và ngược lại).
 */

export type TrackAccess = "free" | "premium";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const AUDIO_FILE = `${UUID}\\.(?:mp3|m4a)`;

export const FREE_KEY_PREFIX = "tracks/";
export const PREMIUM_KEY_PREFIX = "premium/tracks/";

/** Key hợp lệ của file premium bất kỳ bài nào — Worker chỉ phục vụ key khớp mẫu này (không thể ".." hay đoạn thừa). */
export const PREMIUM_STREAM_KEY_RE = new RegExp(`^premium/tracks/${UUID}/${AUDIO_FILE}$`);

export const parseAccess = (v: unknown): TrackAccess | null => (v === "free" || v === "premium" ? v : null);

/** Thư mục chứa file audio của bài theo access. */
export const audioKeyPrefix = (trackId: string, access: TrackAccess) => `${access === "premium" ? PREMIUM_KEY_PREFIX : FREE_KEY_PREFIX}${trackId}/`;

/** Cả hai thư mục có thể chứa file của bài (để xoá file khi xoá bài / đổi access). */
export const trackKeyPrefixes = (trackId: string) => [audioKeyPrefix(trackId, "free"), audioKeyPrefix(trackId, "premium")];

export const isPremiumKey = (key: unknown): boolean => typeof key === "string" && key.startsWith("premium/");

/** Access suy ra từ key (không kiểm hình dạng key — chỉ nhìn tiền tố). */
export const accessOfKey = (key: unknown): TrackAccess => (isPremiumKey(key) ? "premium" : "free");

/** Key audio có đúng là file do mình cấp cho bài này, ở đúng thư mục của `access`? Link ngoài (http…) luôn sai. */
export const keyMatchesAccess = (trackId: string, key: unknown, access: unknown): boolean => {
  const a = parseAccess(access);
  if (!a || typeof key !== "string" || typeof trackId !== "string" || !trackId) return false;
  const prefix = audioKeyPrefix(trackId, a);
  return key.startsWith(prefix) && new RegExp(`^${AUDIO_FILE}$`).test(key.slice(prefix.length));
};

/** Thông báo lỗi cho server action khi (key, access) không khớp; null = hợp lệ. */
export const accessKeyError = (trackId: string, key: unknown, access: unknown): string | null => {
  if (!parseAccess(access)) return "Invalid access";
  return keyMatchesAccess(trackId, key, access) ? null : "Invalid audio file";
};

/**
 * Kế hoạch đổi access của bài đã có file: COPY sang thư mục của access mới (cùng tên file), rồi mới đổi DB, rồi xoá file cũ —
 * thứ tự này để lỗi giữa chừng không bao giờ làm mất file. Hàm thuần: route / action chỉ việc thực thi kết quả.
 *   { noop }       access đã đúng, không làm gì
 *   { error }      không đổi được (link ngoài, key lệch access, access lạ)
 *   { fromKey, toKey }
 */
export type AccessChangePlan = { error: string } | { noop: true } | { fromKey: string; toKey: string };

export function planAccessChange(trackId: string, audioKey: unknown, currentAccess: unknown, target: unknown): AccessChangePlan {
  const to = parseAccess(target);
  if (!to) return { error: "Invalid access" };
  const from = parseAccess(currentAccess);
  if (!from) return { error: "Invalid song" };
  if (from === to) return { noop: true };
  // file phải do mình cấp cho bài này ở đúng thư mục của access hiện tại (link ngoài như SoundHelix không thể chuyển)
  if (!keyMatchesAccess(trackId, audioKey, from)) return { error: "Only uploaded files can change access" };
  const fromKey = audioKey as string;
  return { fromKey, toKey: audioKeyPrefix(trackId, to) + fromKey.slice(audioKeyPrefix(trackId, from).length) };
}
