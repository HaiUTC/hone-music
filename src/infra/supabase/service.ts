import { createClient } from "@supabase/supabase-js";

/**
 * Client service-role (BỎ QUA RLS) cho webhook Stripe và đồng bộ gói. Chỉ gọi trong server code (route handler / Server Action)
 * sau khi đã xác thực người gọi. Không bao giờ import vào Client Component — khoá service role sẽ lộ.
 */
export function supabaseService() {
  if (typeof window !== "undefined") throw new Error("supabaseService() is server-only");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
