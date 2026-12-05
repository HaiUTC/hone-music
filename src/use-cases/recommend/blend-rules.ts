/** Luật của Blend (hằng số + quyết định thuần): ai nhận được lời mời, thông báo cho từng trường hợp. Không đụng DB / mạng. */

export const BLEND = {
  /** Lời mời hết hạn sau chừng này ngày. */
  inviteDays: 7,
  /** Mỗi người đóng góp tối đa chừng này bài đã thích (mới nhất trước). Giữ URL của truy vấn `.in()` ngắn. */
  perSide: 60,
  /** Số bài tối đa của playlist Blend. */
  limit: 40,
  /** Mỗi người cần ít nhất chừng này bài đã thích (công khai) thì Blend mới có nghĩa. */
  minLikesEach: 3,
  /** Playlist Blend nhỏ hơn mức này thì không tạo. */
  minTracks: 5,
} as const;

export type BlendRow = {
  id: string;
  inviter_id: string;
  target_id: string;
  status: "pending" | "accepted" | "expired";
  expires_at: string;
  playlist_id: string | null;
};

export type BlendFail = "invalid" | "self" | "expired" | "done" | "already" | "used" | "not_enough" | "no_user" | "failed";

/** Thông báo hiển thị cho người dùng (tiếng Anh). `invalid` cố ý mơ hồ: không cho người lạ dò xem mã có tồn tại hay không. */
export const BLEND_MESSAGES: Record<BlendFail, string> = {
  invalid: "This invite link isn't valid.",
  self: "This is your own invite — send the link to the person you want to blend with.",
  expired: "This invite has expired. Ask them to send you a new one.",
  done: "You two already blended.",
  already: "You two already have a Blend.",
  used: "This invite was already used.",
  not_enough: "You two need to like a few more songs before you can blend.",
  no_user: "We couldn't find that person.",
  failed: "Couldn't create the Blend. Please try again.",
};

export const inviteExpiry = (now: Date) => new Date(now.getTime() + BLEND.inviteDays * 86_400_000);

/**
 * Người `me` bấm nhận lời mời `row` được không?
 * - không có hàng, hoặc không phải người nhận (và không phải người mời) → `invalid` (không lộ gì)
 * - chính người mời mở link của mình → `self`
 * - đã nhận rồi → `done` (người nhận mở lại link: đưa tới playlist)
 * - hết hạn (status đã `expired` hoặc quá `expires_at`) → `expired`
 */
export function checkAccept(row: BlendRow | null, me: string, now: Date): { ok: true } | { ok: false; code: Extract<BlendFail, "invalid" | "self" | "expired" | "done"> } {
  if (!row) return { ok: false, code: "invalid" };
  if (row.inviter_id === me) return { ok: false, code: "self" };
  if (row.target_id !== me) return { ok: false, code: "invalid" };
  if (row.status === "accepted") return { ok: false, code: "done" };
  if (row.status === "expired" || Date.parse(row.expires_at) <= now.getTime()) return { ok: false, code: "expired" };
  return { ok: true };
}

export const blendName = (inviter: string, target: string) => `${inviter} + ${target}`;
export const blendDescription = (inviter: string, target: string) => `A blend of ${inviter} and ${target}'s favorites.`;
