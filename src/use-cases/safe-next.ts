/** Đường dẫn nội bộ an toàn để chuyển tới sau đăng nhập (chặn open redirect như //evil.com). */
export const safeNext = (v: unknown, fallback = "/") =>
  typeof v === "string" && v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") ? v : fallback;

/** Trang "Email confirmed" mang theo `next` (vd. link mời) để nút Log in quay lại đúng chỗ; `/` thì không cần. */
export const verifiedPath = (next: string) => (next === "/" ? "/auth/verified" : `/auth/verified?next=${encodeURIComponent(next)}`);

/** Nút "Log in" của trang xác nhận: giữ `next` an toàn. */
export const loginPath = (next: unknown) => {
  const n = safeNext(next);
  return n === "/" ? "/login" : `/login?next=${encodeURIComponent(n)}`;
};
