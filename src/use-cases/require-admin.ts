import { supabaseServer } from "@/infra/supabase/server";

/** Guard cho Server Action / route admin: trả về client + user nếu người gọi là admin, không thì null. */
export async function requireAdmin() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data } = await sb.from("profiles").select("role").eq("id", user.id).single();
  return data?.role === "admin" ? { sb, user } : null;
}
