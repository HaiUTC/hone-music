import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authPath } from "@/use-cases/safe-next";

const PUBLIC = ["/auth/", "/api/billing/webhook", "/api/ai-music/callback", "/api/stream/", "/terms", "/privacy", "/refund"]; // webhook Stripe tự xác thực bằng chữ ký; callback kie.ai không tin body (luôn hỏi lại recordInfo); /api/stream tự trả 401 JSON (thẻ <audio> không theo được redirect sang trang đăng nhập)
// trang cũ đã thay bằng modal trên trang chủ; chỉ còn chuyển hướng cho link / bookmark cũ
const OLD_AUTH_PAGES: Record<string, "login" | "signup" | "forgot"> = { "/login": "login", "/signup": "signup", "/forgot-password": "forgot" };

/** Refresh session + guard route: chưa đăng nhập → trang chủ + modal đăng nhập (riêng `/` hiện home của khách), /admin chỉ role admin. */
export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await sb.auth.getUser();
  const path = req.nextUrl.pathname;

  const go = (to: string) => {
    const r = NextResponse.redirect(new URL(to, req.url));
    res.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  // /welcome chỉ là đích rewrite nội bộ của `/` cho khách, không cho vào trực tiếp
  if (path === "/welcome") return go("/");
  // /login, /signup, /forgot-password cũ: khách → mở modal ở trang chủ (giữ next), đã đăng nhập → trang chủ
  if (path in OLD_AUTH_PAGES) return go(user ? "/" : authPath(OLD_AUTH_PAGES[path], req.nextUrl.searchParams.get("next")));
  // khách ở `/`: giữ URL, hiện home của khách (route group (guest)); giữ query để modal tự mở (?auth=login)
  if (!user && path === "/") {
    const to = new URL("/welcome", req.url);
    to.search = req.nextUrl.search;
    const r = NextResponse.rewrite(to, { request: req });
    res.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  }
  // chưa đăng nhập: về trang chủ với modal đăng nhập, nhớ trang đang vào (vd. link mời) để quay lại sau khi đăng nhập
  if (!user) return PUBLIC.some((p) => path.startsWith(p)) ? res : go(authPath("login", path + req.nextUrl.search));
  if (path.startsWith("/admin")) {
    const { data } = await sb.from("profiles").select("role").eq("id", user.id).single();
    if (data?.role !== "admin") return go("/");
  }
  return res;
}

// file metadata (robots, sitemap, manifest, icon, ảnh chia sẻ) phải công khai cho trình duyệt / bot, không qua guard
export const config = { matcher: ["/((?!_next/static|_next/image|robots\\.txt|sitemap\\.xml|manifest\\.webmanifest|icon\\.svg|apple-icon|opengraph-image|twitter-image).*)"] };
