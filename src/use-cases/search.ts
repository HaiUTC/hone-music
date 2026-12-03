import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import type { ListTrack } from "@/domain/types";
import { listArtistTracks } from "@/use-cases/list-artist-tracks";
import { listFeaturingPlaylists } from "@/use-cases/list-featuring-playlists";
import { toListTrack, type TrackRow } from "@/use-cases/to-list-track";

export type Hit = {
  kind: "artist" | "song" | "playlist";
  id: string;
  title: string;
  /** song → tên nghệ sĩ; playlist → tên chủ; artist → rỗng */
  subtitle: string;
  href: string;
  image: string | null;
  track?: ListTrack;
};

export const trackToHit = (track: ListTrack): Hit => ({ kind: "song", id: track.id, title: track.title, subtitle: track.artist, href: "", image: track.cover, track });

const KIND_ORDER = { artist: 0, song: 1, playlist: 2 };
/** 0 = trùng hẳn, 1 = bắt đầu bằng, 2 = chứa */
const score = (title: string, q: string) => {
  const t = title.toLowerCase(), s = q.toLowerCase();
  return t === s ? 0 : t.startsWith(s) ? 1 : 2;
};

/** Tìm bài / nghệ sĩ / playlist theo tên (ilike), đã xếp hạng. RLS tự lọc những gì user được phép thấy. */
export async function findHits(query: string, lim = { songs: 30, artists: 20, playlists: 20 }): Promise<Hit[]> {
  const sb = await supabaseServer();
  const none = Promise.resolve({ data: [] as never[] });
  const like = `%${query.replace(/[\\%_]/g, "\\$&")}%`;

  const [{ data: tracks }, { data: artists }, { data: playlists }] = await Promise.all([
    lim.songs ? sb.from("tracks").select("id,title,audio_key,cover_key,duration,artist_id,owner_id,artists(name)").ilike("title", like).limit(lim.songs) : none,
    lim.artists ? sb.from("artists").select("id,name,image_key").ilike("name", like).limit(lim.artists) : none,
    lim.playlists ? sb.from("playlists").select("id,name,owner_id").ilike("name", like).limit(lim.playlists) : none,
  ]);

  // tên chủ: bài Suno (không có artist) và playlist
  const ownerIds = [...new Set([
    ...(tracks ?? []).filter((t) => !t.artist_id).map((t) => t.owner_id as string),
    ...(playlists ?? []).map((p) => p.owner_id as string),
  ])];
  const { data: owners } = ownerIds.length ? await sb.from("public_profiles").select("id,display_name").in("id", ownerIds) : { data: [] };
  const ownerName = new Map((owners ?? []).map((o) => [o.id as string, o.display_name as string]));

  const hits: Hit[] = [
    ...(artists ?? []).map((a): Hit => ({ kind: "artist", id: a.id, title: a.name, subtitle: "", href: `/artist/${a.id}`, image: mediaUrl(a.image_key) })),
    ...(tracks ?? []).map((t): Hit => {
      const a = (Array.isArray(t.artists) ? t.artists[0] : t.artists) as { name: string } | null;
      const name = t.artist_id ? a?.name ?? "" : ownerName.get(t.owner_id as string) ?? "";
      const track = toListTrack(t as TrackRow, name, t.artist_id ? `/artist/${t.artist_id}` : `/user/${t.owner_id}`);
      return trackToHit(track);
    }),
    ...(playlists ?? []).map((p): Hit => ({ kind: "playlist", id: p.id, title: p.name, subtitle: ownerName.get(p.owner_id as string) ?? "", href: `/playlist/${p.id}`, image: null })),
  ].sort((a, b) => score(a.title, query) - score(b.title, query) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);

  return hits;
}

/** Chỉ bài hát (panel "Add to playlist"): tối đa 20. */
export const suggestSongs = (query: string) => findHits(query, { songs: 20, artists: 0, playlists: 0 });

/** Gợi ý nhanh cho popover ở ô search: tối đa 8 kết quả. */
export const suggest = async (query: string) => (await findHits(query, { songs: 5, artists: 3, playlists: 3 })).slice(0, 8);

/** Trang kết quả đầy đủ: kết quả đã xếp hạng + top result (+ bài / playlist "Featuring" nếu top là nghệ sĩ). */
export async function search(query: string) {
  const hits = await findHits(query);
  // kết quả đầu: nếu là nghệ sĩ thì lấy thêm bài để phát + playlist "Featuring"
  const top = hits[0];
  const [topTracks, featuring] = top?.kind === "artist"
    ? await Promise.all([listArtistTracks(top.id, top.title), listFeaturingPlaylists(top.id)])
    : [top?.track ? [top.track] : [], []];

  return { hits, top, topTracks, featuring };
}
