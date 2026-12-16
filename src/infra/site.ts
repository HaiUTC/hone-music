/** Thông tin site dùng cho metadata / sitemap / manifest. URL lấy từ NEXT_PUBLIC_SITE_URL (production: https://music.honetrade.com). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://music.honetrade.com").replace(/\/+$/, "");
export const SITE_NAME = "Rhythm";
export const SITE_TAGLINE = "Music for everyone";
export const SITE_DESCRIPTION = "Rhythm is a music streaming web app: listen to songs and artists, build and share playlists, and follow your favourite artists.";
export const THEME_COLOR = "#121212";
/** Email hỗ trợ hiển thị trong trang Terms / Privacy / Refund. Để trống (không đặt NEXT_PUBLIC_SUPPORT_EMAIL) thì các trang đó không in dòng liên hệ. */
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "";
/** Ngày cập nhật gần nhất của các trang pháp lý (sửa khi nội dung đổi). */
export const LEGAL_UPDATED = "December 7, 2026";
