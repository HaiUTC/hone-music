import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/infra/supabase/server";
import { safeNext } from "@/use-cases/safe-next";

/** Đổi `code` (OAuth / link email) lấy session rồi chuyển tới `next`. Xác nhận email xong thì đăng xuất tab này (chỉ hiện thông báo). */
export async function GET(req: NextRequest) {
  const { searchParams, origin } = req.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));
  if (code) {
    const sb = await supabaseServer();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) {
      if (new URL(next, origin).pathname === "/auth/verified") await sb.auth.signOut({ scope: "local" });
      return NextResponse.redirect(origin + next);
    }
  }
  return NextResponse.redirect(`${origin}/?auth=login`);
}
