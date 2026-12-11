import type { SupabaseClient } from "@supabase/supabase-js";

/** Lời mời Blend đang chờ gửi cho người dùng (hiện ở Home để họ biết mà nhận, không phải chờ ai đó gửi link). */
export type PendingBlendInvite = { code: string; inviterName: string; expiresAt: string };

const MAX = 5;

/**
 * Chỉ các lời mời `pending` chưa hết hạn mà `userId` là NGƯỜI NHẬN, mới nhất trước, tối đa 5. Dùng client của user: RLS (`blends read`) chỉ trả hàng của chính họ,
 * nên mã mời không lộ cho ai khác. Lỗi đọc → [] (Home vẫn hiện bình thường, chỉ thiếu thông báo).
 */
export async function listPendingBlendInvites(sb: SupabaseClient, userId: string, now: Date = new Date()): Promise<PendingBlendInvite[]> {
  const r = await sb.from("blends").select("code,inviter_id,expires_at").eq("target_id", userId).eq("status", "pending").gt("expires_at", now.toISOString()).order("created_at", { ascending: false }).limit(MAX);
  if (r.error || !r.data?.length) return [];
  const rows = r.data as { code: string; inviter_id: string; expires_at: string }[];
  const p = await sb.from("public_profiles").select("id,display_name").in("id", [...new Set(rows.map((x) => x.inviter_id))]);
  const names = new Map(((p.data ?? []) as { id: string; display_name: string }[]).map((x) => [x.id, x.display_name]));
  return rows.map((x) => ({ code: x.code, inviterName: names.get(x.inviter_id) ?? "Someone", expiresAt: x.expires_at }));
}
