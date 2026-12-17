import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
const origin = (v?: string) => { try { return v ? new URL(v).origin : ""; } catch { return ""; } };
const uniq = (list: string[]) => [...new Set(list.filter(Boolean))];

// Các nơi trình duyệt được phép nối tới (khớp những gì app thật sự dùng): Supabase (REST + realtime), R2 (upload ảnh bằng URL ký sẵn), CDN ảnh / nhạc, Worker phát nhạc Premium.
const supabase = origin(process.env.NEXT_PUBLIC_SUPABASE_URL);
// SDK ký URL upload dạng `<bucket>.<account>.r2…` nên cần `*.` (bucket public lẫn premium).
const r2Api = process.env.R2_ACCOUNT_ID ? `https://*.${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : "";
const media = origin(process.env.R2_PUBLIC_URL);
const stream = origin(process.env.STREAM_BASE_URL);

/**
 * Content-Security-Policy ở chế độ REPORT-ONLY: trình duyệt chỉ GHI cảnh báo vào Console khi có thứ vi phạm, KHÔNG chặn gì (không thể làm hỏng app).
 * Sau một thời gian chạy production mà Console sạch, đổi tên header thành `Content-Security-Policy` để bắt đầu chặn thật.
 * Next cần script inline (dữ liệu hydrate) nên còn 'unsafe-inline'; dev cần thêm 'unsafe-eval' cho HMR.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src ${uniq(["'self'", "data:", "blob:", media, "https:"]).join(" ")}`,
  `media-src ${uniq(["'self'", "blob:", media, stream]).join(" ")}`,
  `connect-src ${uniq(["'self'", supabase, supabase.replace(/^https:/, "wss:"), r2Api, media, stream]).join(" ")}`,
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  devIndicators: false, // tắt badge Next.js ở góc dưới (lỗi compile / runtime vẫn hiện)
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" }, // không cho trang khác nhúng Hone vào iframe (chống clickjacking)
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        { key: "Content-Security-Policy-Report-Only", value: csp },
        ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
      ],
    }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
