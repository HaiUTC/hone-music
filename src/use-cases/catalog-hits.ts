import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { sortRanked, type Kind } from "@/use-cases/search-rank";
import { toListTrack, type TrackRow } from "@/use-cases/to-list-track";
import type { Hit } from "@/use-cases/search";

export type Sb = Awaited<ReturnType<typeof supabaseServer>>;
export type Limits = { songs: number; artists: number; playlists: number };
export const DEFAULT_LIMITS: Limits = { songs: 30, artists: 20, playlists: 20 };

/** Hit kèm hạng từ search_catalog (0 trùng · 1 bắt đầu bằng · 2 chứa · 3 gần đúng · 4 lyric · 5 chỉ khớp ngữ nghĩa). */
export type RankedHit = { kind: Kind; rank: number; score: number; hit: Hit };
type Row = { kind: Kind; id: string; rank: number; score: number; snippet: string | null };

const key = (kind: string, id: string) => `${kind}:${id}`;
export const hitKey = (h: Hit) => key(h.kind, h.id);

/** Nạp chi tiết (ảnh, nghệ sĩ, chủ playlist…) cho các id đã chọn. RLS tự bỏ những gì user không được thấy → thiếu trong kết quả. Khoá `kind:id`. */
export async function loadHits(sb: Sb, rows: { kind: Kind; id: string }[]): Promise<Map<string, Hit>> {
  const ids = (kind: Kind) => [...new Set(rows.filter((r) => r.kind === kind).map((r) => r.id))];
  const none = Promise.resolve({ data: [] as never[] });
  const [songIds, artistIds, playlistIds] = [ids("song"), ids("artist"), ids("playlist")];
  const [{ data: tracks }, { data: artists }, { data: playlists }] = await Promise.all([
    songIds.length ? sb.from("tracks").select("id,title,audio_key,cover_key,duration,access,artist_id,owner_id,artists(name)").in("id", songIds) : none,
    artistIds.length ? sb.from("artists").select("id,name,image_key").in("id", artistIds) : none,
    playlistIds.length ? sb.from("playlists").select("id,name,owner_id").in("id", playlistIds) : none,
  ]);

  // tên chủ: bài Suno (không có artist) và playlist
  const ownerIds = [...new Set([
    ...(tracks ?? []).filter((t) => !t.artist_id).map((t) => t.owner_id as string),
    ...(playlists ?? []).map((p) => p.owner_id as string),
  ])];
  const { data: owners } = ownerIds.length ? await sb.from("public_profiles").select("id,display_name").in("id", ownerIds) : { data: [] };
  const ownerName = new Map((owners ?? []).map((o) => [o.id as string, o.display_name as string]));

  const out = new Map<string, Hit>();
  for (const a of artists ?? []) out.set(key("artist", a.id), { kind: "artist", id: a.id, title: a.name, subtitle: "", href: `/artist/${a.id}`, image: mediaUrl(a.image_key) });
  for (const t of tracks ?? []) {
    const a = (Array.isArray(t.artists) ? t.artists[0] : t.artists) as { name: string } | null;
    const name = t.artist_id ? a?.name ?? "" : ownerName.get(t.owner_id as string) ?? "";
    const track = toListTrack(t as TrackRow, name, t.artist_id ? `/artist/${t.artist_id}` : `/user/${t.owner_id}`);
    out.set(key("song", t.id), { kind: "song", id: t.id, title: track.title, subtitle: track.artist, href: "", image: track.cover, track });
  }
  for (const p of playlists ?? []) out.set(key("playlist", p.id), { kind: "playlist", id: p.id, title: p.name, subtitle: ownerName.get(p.owner_id as string) ?? "", href: `/playlist/${p.id}`, image: null });
  return out;
}

/** Dự phòng khi RPC search_catalog chưa có (chưa chạy migration 0011): tìm `ilike` như bản cũ, xếp hạng 0 / 1 / 2. */
async function legacyRows(sb: Sb, query: string, lim: Limits): Promise<Row[]> {
  const none = Promise.resolve({ data: [] as never[] });
  const like = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const [{ data: tracks }, { data: artists }, { data: playlists }] = await Promise.all([
    lim.songs ? sb.from("tracks").select("id,title").ilike("title", like).limit(lim.songs) : none,
    lim.artists ? sb.from("artists").select("id,name").ilike("name", like).limit(lim.artists) : none,
    lim.playlists ? sb.from("playlists").select("id,name").ilike("name", like).limit(lim.playlists) : none,
  ]);
  const rank = (title: string) => { const t = title.toLowerCase(), s = query.toLowerCase(); return t === s ? 0 : t.startsWith(s) ? 1 : 2; };
  return [
    ...(artists ?? []).map((a): Row => ({ kind: "artist", id: a.id, rank: rank(a.name), score: 0, snippet: null })),
    ...(tracks ?? []).map((t): Row => ({ kind: "song", id: t.id, rank: rank(t.title), score: 0, snippet: null })),
    ...(playlists ?? []).map((p): Row => ({ kind: "playlist", id: p.id, rank: rank(p.name), score: 0, snippet: null })),
  ];
}

/**
 * Tầng 1 (mọi user): tìm bài / nghệ sĩ / playlist qua RPC `search_catalog` (bỏ dấu, trigram, lyric). RLS tự lọc theo người gọi.
 * Trả kết quả đã xếp hạng (rank → loại → độ giống), kèm rank để biết có cần "Did you mean".
 */
export async function findRanked(query: string, lim: Limits = DEFAULT_LIMITS, client?: Sb): Promise<RankedHit[]> {
  const sb = client ?? (await supabaseServer());
  const { data, error } = await sb.rpc("search_catalog", { p_q: query, p_songs: lim.songs, p_artists: lim.artists, p_playlists: lim.playlists });
  if (error) console.error("[search] search_catalog failed, using legacy ilike:", error.code ?? error.message);
  const rows: Row[] = error ? await legacyRows(sb, query, lim) : (data ?? []);
  const hits = await loadHits(sb, rows);
  const ranked = rows.flatMap((r): RankedHit[] => {
    const hit = hits.get(key(r.kind, r.id));
    if (!hit) return [];
    if (r.kind === "song" && r.snippet) hit.match = { kind: "lyric", text: r.snippet };
    return [{ kind: r.kind, rank: r.rank, score: r.score, hit }];
  });
  return sortRanked(ranked);
}
