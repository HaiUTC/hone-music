import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC = ["/login", "/signup", "/forgot-password", "/auth/"];
const AUTH_ONLY = ["/login", "/signup"]; // đã đăng nhập thì không vào lại

/** Refresh session + guard route: chưa đăng nhập → /login (riêng `/` hiện home của khách), /admin chỉ role admin. */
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
  // khách ở `/`: giữ URL, hiện home của khách (route group (guest))
  if (!user && path === "/") {
    const r = NextResponse.rewrite(new URL("/welcome", req.url), { request: req });
    res.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  }
  // chưa đăng nhập: về /login, nhớ trang đang vào (vd. link mời) để quay lại sau khi đăng nhập
  if (!user) return PUBLIC.some((p) => path.startsWith(p)) ? res : go(`/login?next=${encodeURIComponent(path + req.nextUrl.search)}`);
  if (AUTH_ONLY.includes(path)) return go("/");
  if (path.startsWith("/admin")) {
    const { data } = await sb.from("profiles").select("role").eq("id", user.id).single();
    if (data?.role !== "admin") return go("/");
  }
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
