import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/infra/supabase/server";
import { premiumAliasTarget } from "@/use-cases/billing-paths";
import { loginPath } from "@/use-cases/safe-next";

/**
 * Không còn trang /premium: gói + thanh toán nằm ở tab Premium trong hồ sơ của chính người dùng.
 * Route này chỉ là lối tắt "đưa tôi tới trang Premium của tôi" cho các nút Upgrade khắp app, bookmark và email cũ (giữ nguyên query).
 */
export async function GET(req: NextRequest) {
  const { data: { user } } = await (await supabaseServer()).auth.getUser();
  if (!user) return NextResponse.redirect(new URL(loginPath("/premium"), req.url));
  return NextResponse.redirect(new URL(premiumAliasTarget(user.id, req.nextUrl.searchParams), req.url));
}
