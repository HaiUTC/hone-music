import type { MetadataRoute } from "next";
import { SITE_URL } from "@/infra/site";

// Hầu hết trang cần đăng nhập → chỉ cho index trang chủ; chặn các đường dẫn riêng tư / API.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/auth/", "/invite/", "/search", "/liked"] }, sitemap: `${SITE_URL}/sitemap.xml` };
}
