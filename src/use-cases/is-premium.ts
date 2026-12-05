import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Người dùng có Premium không (RPC `is_premium`: admin / gói còn hiệu lực / thành viên Family).
 * Không truyền userId = chính người đang đăng nhập. Lỗi → false (đóng khi lỗi, không vô tình mở quyền).
 */
export async function isPremium(sb: SupabaseClient, userId?: string): Promise<boolean> {
  const { data, error } = await sb.rpc("is_premium", userId ? { uid: userId } : {});
  if (error) {
    console.error("[is_premium]", error.message);
    return false;
  }
  return data === true;
}
