import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { playlistImages } from "@/use-cases/playlist-images";
import { buildRecents, type RecentItem, type RecentsInput } from "@/use-cases/recents";

const DAYS = 30;
type One<T> = T | T[] | null | undefined;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

type Playlist = { id: string; name: string; cover_key: string | null };
type Artist = { id: string; name: string; image_key: string | null };
type Play = { created_at: string; source_type: string | null; source_id: string | null; tracks: One<{ artists: One<Artist> }> };

const artistEntity = (a: Artist) => ({ id: a.id, name: a.name, image: mediaUrl(a.image_key) });

/** Hoạt động 30 ngày qua của chính người đăng nhập (RLS). Nguồn nào lỗi thì coi như trống, trang chủ vẫn chạy. */
export async function listRecents(): Promise<RecentItem[]> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return [];
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();

  const [plays, likes, members, saves] = await Promise.all([
    sb.from("play_events").select("created_at,source_type,source_id,tracks(artists(id,name,image_key))").eq("user_id", user.id).gte("created_at", since).order("created_at", { ascending: false }).limit(100),
    sb.from("likes").select("created_at,tracks(cover_key)").eq("user_id", user.id).gte("created_at", since).limit(200),
    sb.from("playlist_members").select("playlists(id,name,cover_key)").eq("user_id", user.id),
    sb.from("saved_playlists").select("saved_at,playlists(id,name,cover_key)").eq("user_id", user.id).gte("saved_at", since),
  ]);

  const mine = new Map((members.data ?? []).flatMap((r) => { const p = one(r.playlists as One<Playlist>); return p ? [[p.id, p] as const] : []; }));
  const history = (plays.data ?? []) as unknown as Play[];
  const sourceIds = (type: string) => [...new Set(history.filter((p) => p.source_type === type && p.source_id).map((p) => p.source_id!))];
  const playlistIds = sourceIds("playlist"), artistIds = sourceIds("artist");

  const [addedRows, playedLists, playedArtists] = await Promise.all([
    mine.size ? sb.from("playlist_tracks").select("playlist_id,added_at,tracks(cover_key)").in("playlist_id", [...mine.keys()]).gte("added_at", since).limit(500) : { data: [] },
    playlistIds.length ? sb.from("playlists").select("id,name,cover_key").in("id", playlistIds) : { data: [] },
    artistIds.length ? sb.from("artists").select("id,name,image_key").in("id", artistIds) : { data: [] },
  ]);
  const lists = new Map(((playedLists.data ?? []) as Playlist[]).map((p) => [p.id, p]));
  const artists = new Map(((playedArtists.data ?? []) as Artist[]).map((a) => [a.id, a]));

  const savedLists = (saves.data ?? []).flatMap((r) => { const p = one(r.playlists as One<Playlist>); return p ? [p] : []; });
  const images = await playlistImages(sb, [...mine.values(), ...lists.values(), ...savedLists]);
  const playlistEntity = (p: Playlist) => ({ id: p.id, name: p.name, image: images.get(p.id) ?? null });

  // nghe từ playlist → thẻ playlist; còn lại (trang nghệ sĩ, tìm kiếm, hàng đợi…) → thẻ nghệ sĩ
  const played = history.flatMap((p): RecentsInput["played"] => {
    const at = p.created_at;
    if (p.source_type === "playlist") { const l = lists.get(p.source_id ?? ""); return l ? [{ kind: "playlist", at, ...playlistEntity(l) }] : []; }
    const a = (p.source_type === "artist" ? artists.get(p.source_id ?? "") : null) ?? one(one(p.tracks)?.artists);
    return a ? [{ kind: "artist", at, ...artistEntity(a) }] : [];
  });

  return buildRecents({
    played,
    liked: (likes.data ?? []).map((r) => ({ at: r.created_at as string, cover: mediaUrl(one(r.tracks as One<{ cover_key: string | null }>)?.cover_key) })),
    added: (addedRows.data ?? []).flatMap((r) => {
      const p = mine.get(r.playlist_id as string);
      return p ? [{ playlist: playlistEntity(p), at: r.added_at as string, cover: mediaUrl(one(r.tracks as One<{ cover_key: string | null }>)?.cover_key) }] : [];
    }),
    saved: (saves.data ?? []).flatMap((r) => { const p = one(r.playlists as One<Playlist>); return p ? [{ at: r.saved_at as string, ...playlistEntity(p) }] : []; }),
  });
}
