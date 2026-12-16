export type ShareType = "track" | "artist" | "playlist";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** Toast dùng chung (giữ nguyên chữ cũ của nút Share ở trang playlist). */
export const SHARE_COPIED = "Link copied to clipboard";
export const SHARE_COPY_FAILED = "Couldn't copy the link";

export const sharePath = (type: ShareType, id: string) => `/${type}/${id}`;

/**
 * Link chia sẻ: `/<type>/<id>?ref=<id người chia sẻ>`. Có `ref` thì lúc người đã đăng nhập mở link mới tính 1 lượt chia sẻ;
 * `ref` chỉ nhận uuid hợp lệ (không có / sai = link thường, không tính).
 */
export function shareUrl(type: ShareType, id: string, origin: string, sharerId?: string | null) {
  const base = `${origin.replace(/\/+$/, "")}${sharePath(type, id)}`;
  return isUuid(sharerId) ? `${base}?ref=${sharerId.toLowerCase()}` : base;
}

/** Đọc `?ref=` từ query string (chuỗi `?a=b` hoặc URLSearchParams); chỉ trả uuid hợp lệ (chữ thường), còn lại null. */
export function parseShareRef(search: string | URLSearchParams | null | undefined): string | null {
  if (search == null) return null;
  const ref = (typeof search === "string" ? new URLSearchParams(search) : search).get("ref");
  return isUuid(ref) ? ref.toLowerCase() : null;
}

/** Câu kèm link khi chia sẻ bằng hộp thoại của hệ điều hành. */
export function shareText(type: ShareType, title: string) {
  const t = title.trim();
  if (type === "track") return `Listen to "${t}" on Rhythm`;
  if (type === "artist") return `Listen to ${t} on Rhythm`;
  return `Check out the playlist "${t}" on Rhythm`;
}

/** Dùng hộp thoại chia sẻ của hệ điều hành chỉ khi có `navigator.share` VÀ thiết bị cảm ứng (điện thoại / máy tính bảng); máy tính để bàn → copy link. */
export const shouldShareNatively = (env: { canShare: boolean; coarsePointer: boolean }) => env.canShare && env.coarsePointer;

/** Người dùng đóng hộp thoại chia sẻ (AbortError) — không phải lỗi, im lặng. */
export const isShareAbort = (err: unknown) => typeof err === "object" && err !== null && (err as { name?: unknown }).name === "AbortError";
