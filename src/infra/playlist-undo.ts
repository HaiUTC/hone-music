import { supabaseService } from "@/infra/supabase/service";

/**
 * Gỡ playlist VỪA tạo mà chèn bài lỗi. RLS chỉ cho admin xoá playlist nên phải dùng service role (chỉ gọi ngay sau khi chính server vừa tạo playlist này
 * cho người dùng đã xác thực, bằng id server tự giữ — không bao giờ nhận id từ client).
 */
export async function deleteNewPlaylist(id: string): Promise<{ error: { message: string } | null }> {
  const r = await supabaseService().from("playlists").delete().eq("id", id).select("id");
  if (r.error) return { error: r.error };
  return r.data?.length ? { error: null } : { error: { message: "playlist not found" } };
}
