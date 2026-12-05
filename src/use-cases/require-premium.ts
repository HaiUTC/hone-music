import { supabaseServer } from "@/infra/supabase/server";
import { isPremium } from "@/use-cases/is-premium";

/** Guard cho Server Action / route Premium: trả về client + user nếu người gọi đăng nhập VÀ có Premium, không thì null. */
export async function requirePremium() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  return (await isPremium(sb)) ? { sb, user } : null;
}
