/** Đường dẫn của khu Premium & billing: nằm trong hồ sơ của CHÍNH người dùng, tab Premium (`/user/<id>?tab=premium`). Thuần logic. */

export type ProfileTab = "profile" | "premium";
export type PremiumView = "overview" | "plans" | "history";

const one = (v: unknown) => (Array.isArray(v) ? v[0] : v);

/** `?tab=` — chỉ `premium` hoặc mặc định `profile`. */
export const parseProfileTab = (v: unknown): ProfileTab => (one(v) === "premium" ? "premium" : "profile");
/** `?view=` trong tab Premium: danh sách gói / lịch sử thanh toán / tổng quan (mặc định). */
export const parsePremiumView = (v: unknown): PremiumView => { const x = one(v); return x === "plans" || x === "history" ? x : "overview"; };

/** `/user/<id>?tab=premium[&view=…][&notice=…]…` — bỏ qua tham số rỗng / không có. Giá trị được mã hoá URL. */
export function premiumPath(userId: string, params: Record<string, string | undefined> = {}): string {
  const q = new URLSearchParams({ tab: "premium" });
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  return `/user/${userId}?${q.toString()}`;
}

/** Link cũ `/premium?…` (bookmark, email, nút Upgrade khắp app) → trang Premium của người dùng, giữ nguyên query (checkout, joined…). */
export function premiumAliasTarget(userId: string, search: URLSearchParams): string {
  const params: Record<string, string> = {};
  search.forEach((v, k) => { if (k !== "tab") params[k] = v; });
  return premiumPath(userId, params);
}
