import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { playlistImages } from "@/use-cases/playlist-images";

/** Một mục trong Your Library: playlist của mình, playlist đã lưu (chỉ nghe), nghệ sĩ đang theo dõi. */
export type LibraryItem = { key: string; kind: "playlist" | "artist"; href: string; name: string; image: string | null; subtitle: string; round?: boolean; at: string };

type PlaylistRow = { id: string; name: string; cover_key: string | null; owner_id: string };
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

/**
 * Thư viện của user, mới nhất trước: playlist mình là thành viên (theo ngày vào) + playlist đã lưu (theo ngày lưu) + nghệ sĩ đang theo dõi (theo ngày theo dõi).
 * Vừa là thành viên vừa đã lưu → hiện một lần. Playlist đã lưu mà chủ chuyển private → RLS ẩn nên tự biến mất.
 * `me` = tên hiển thị của chính user (phụ đề của Liked Songs).
 */
export async function listLibrary(): Promise<{ me: string; items: LibraryItem[] }> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { me: "", items: [] };

  const cols = "playlists(id,name,cover_key,owner_id)";
  const [{ data: member }, { data: saved }, { data: follows }] = await Promise.all([
    sb.from("playlist_members").select(`joined_at,${cols}`).eq("user_id", user.id),
    sb.from("saved_playlists").select(`saved_at,${cols}`).eq("user_id", user.id),
    sb.from("artist_follows").select("created_at,artists(id,name,image_key)").eq("user_id", user.id),
  ]);
  const mine = (member ?? []).flatMap((r) => { const p = one(r.playlists as PlaylistRow | PlaylistRow[] | null); return p ? [{ p, at: r.joined_at as string }] : []; });
  const mineIds = new Set(mine.map((x) => x.p.id));
  const kept = (saved ?? []).flatMap((r) => { const p = one(r.playlists as PlaylistRow | PlaylistRow[] | null); return p && !mineIds.has(p.id) ? [{ p, at: r.saved_at as string }] : []; });
  const lists = [...mine, ...kept];

  const ids = [...new Set([user.id, ...lists.map((x) => x.p.owner_id)])];
  const { data: people } = await sb.from("public_profiles").select("id,display_name").in("id", ids);
  const name = new Map((people ?? []).map((p) => [p.id as string, p.display_name as string]));

  const images = await playlistImages(sb, lists.map((x) => x.p));
  const items: LibraryItem[] = lists.map(({ p, at }) => ({
    key: `playlist:${p.id}`, kind: "playlist", href: `/playlist/${p.id}`, name: p.name, image: images.get(p.id) ?? null,
    subtitle: `Playlist • ${name.get(p.owner_id) ?? ""}`, at,
  }));
  for (const f of follows ?? []) {
    const a = one(f.artists as { id: string; name: string; image_key: string | null } | { id: string; name: string; image_key: string | null }[] | null);
    if (a) items.push({ key: `artist:${a.id}`, kind: "artist", href: `/artist/${a.id}`, name: a.name, image: mediaUrl(a.image_key), subtitle: "Artist", round: true, at: f.created_at as string });
  }
  items.sort((a, b) => b.at.localeCompare(a.at));
  return { me: name.get(user.id) ?? "", items };
}
