/** Thông tin site dùng cho metadata / sitemap / manifest. URL lấy từ NEXT_PUBLIC_SITE_URL (production: https://music.honetrade.com). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://music.honetrade.com").replace(/\/+$/, "");
export const SITE_NAME = "Hone";
export const SITE_TAGLINE = "Music for everyone";
export const SITE_DESCRIPTION = "Hone is a music streaming web app: listen to songs and artists, build and share playlists, and follow your favourite artists.";
export const THEME_COLOR = "#121212";
