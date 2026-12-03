/** Đường dẫn nội bộ an toàn để chuyển tới sau đăng nhập (chặn open redirect như //evil.com). */
export const safeNext = (v: unknown, fallback = "/") =>
  typeof v === "string" && v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") ? v : fallback;
