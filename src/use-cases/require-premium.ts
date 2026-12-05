import { supabaseServer } from "@/infra/supabase/server";
import { isPremium } from "@/use-cases/is-premium";

/** Guard cho Server Action / route Premium: trả về client + user nếu người gọi đăng nhập VÀ có Premium, không thì null. */
export async function requirePremium() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  return (await isPremium(sb)) ? { sb, user } : null;
}

/** Như requirePremium nhưng phân biệt lý do từ chối cho route API: chưa đăng nhập → 401, đăng nhập mà chưa Premium → 403. */
export async function premiumGate() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { ok: false as const, status: 401, error: "not_signed_in" };
  if (!(await isPremium(sb))) return { ok: false as const, status: 403, error: "premium_required" };
  return { ok: true as const, sb, user };
}
