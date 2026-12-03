import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";

export type LibraryPlaylist = { id: string; name: string; cover: string | null; owner: string };

/** Playlist mà user đang là thành viên (mới tham gia trước) + tên hiển thị của chính user. */
export async function listMyPlaylists(): Promise<{ me: string; items: LibraryPlaylist[] }> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { me: "", items: [] };

  const { data: rows } = await sb.from("playlist_members").select("playlists(id,name,cover_key,owner_id)").eq("user_id", user.id).order("joined_at", { ascending: false });
  const lists = (rows ?? []).map((r) => (Array.isArray(r.playlists) ? r.playlists[0] : r.playlists)).filter(Boolean) as { id: string; name: string; cover_key: string | null; owner_id: string }[];

  const ids = [...new Set([user.id, ...lists.map((p) => p.owner_id)])];
  const { data: people } = await sb.from("public_profiles").select("id,display_name").in("id", ids);
  const name = new Map((people ?? []).map((p) => [p.id as string, p.display_name as string]));

  return {
    me: name.get(user.id) ?? "",
    items: lists.map((p) => ({ id: p.id, name: p.name, cover: mediaUrl(p.cover_key), owner: name.get(p.owner_id) ?? "" })),
  };
}
