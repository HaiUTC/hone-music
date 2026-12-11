import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isInviteCode = (v: string) => UUID.test(v);

/** Xem trước lời mời (người chưa vào cũng xem được tên playlist + người mời). null = mã không hợp lệ. */
export async function getInvite(code: string) {
  if (!isInviteCode(code)) return null;
  const sb = await supabaseServer();
  const [{ data: preview }, { data: { user } }] = await Promise.all([sb.rpc("playlist_invite_preview", { invite: code }), sb.auth.getUser()]);
  const p = preview?.[0];
  if (!p || !user) return null;
  const { count } = await sb.from("playlist_members").select("user_id", { count: "exact", head: true }).eq("playlist_id", p.id).eq("user_id", user.id);
  return { playlistId: p.id as string, name: p.name as string, ownerName: p.owner_name as string, cover: mediaUrl(p.cover_key as string | null | undefined), alreadyMember: (count ?? 0) > 0 };
}
