/** Đường dẫn nội bộ an toàn để chuyển tới sau đăng nhập (chặn open redirect như //evil.com). */
export const safeNext = (v: unknown, fallback = "/") =>
  typeof v === "string" && v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") ? v : fallback;

/** Trang "Email confirmed" mang theo `next` (vd. link mời) để nút Log in quay lại đúng chỗ; `/` thì không cần. */
export const verifiedPath = (next: string) => (next === "/" ? "/auth/verified" : `/auth/verified?next=${encodeURIComponent(next)}`);

/** Địa chỉ mở modal đăng nhập / đăng ký trên trang chủ (không còn trang /login, /signup, /forgot-password): `/?auth=login&next=…`. `next` luôn qua safeNext. */
export const authPath = (mode: "login" | "signup" | "forgot", next?: unknown) => {
  const n = safeNext(next);
  return `/?auth=${mode}${n === "/" ? "" : `&next=${encodeURIComponent(n)}`}`;
};
export const loginPath = (next?: unknown) => authPath("login", next);
