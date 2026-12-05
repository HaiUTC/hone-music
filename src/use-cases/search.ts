import { supabaseServer } from "@/infra/supabase/server";
import type { ListTrack } from "@/domain/types";
import { DEFAULT_LIMITS, findRanked, type Limits } from "@/use-cases/catalog-hits";
import { listArtistTracks } from "@/use-cases/list-artist-tracks";
import { listFeaturingPlaylists } from "@/use-cases/list-featuring-playlists";
import { semanticMerge } from "@/use-cases/semantic-search";
import { wantsCorrection } from "@/use-cases/search-rank";

/** Vì sao bài này hiện ra mà tên không khớp: dòng lyric trùng (tầng 1) hoặc khớp theo ý nghĩa bằng AI (tầng 2). */
export type HitMatch = { kind: "lyric" | "semantic"; text: string };

export type Hit = {
  kind: "artist" | "song" | "playlist";
  id: string;
  title: string;
  /** song → tên nghệ sĩ; playlist → tên chủ; artist → rỗng */
  subtitle: string;
  href: string;
  image: string | null;
  track?: ListTrack;
  match?: HitMatch;
};

export const trackToHit = (track: ListTrack): Hit => ({ kind: "song", id: track.id, title: track.title, subtitle: track.artist, href: "", image: track.cover, track });

/** Tìm bài / nghệ sĩ / playlist theo tên + lyric (bỏ dấu, chịu sai chính tả), đã xếp hạng. RLS tự lọc những gì user được phép thấy. */
export async function findHits(query: string, lim: Limits = DEFAULT_LIMITS): Promise<Hit[]> {
  return (await findRanked(query, lim)).map((r) => r.hit);
}

/** Chỉ bài hát (panel "Add to playlist"): tối đa 20. */
export const suggestSongs = (query: string) => findHits(query, { songs: 20, artists: 0, playlists: 0 });

/** Gợi ý nhanh cho popover ở ô search: tối đa 8 kết quả. Chỉ tầng 1 (không gọi AI khi đang gõ). */
export const suggest = async (query: string) => (await findHits(query, { songs: 5, artists: 3, playlists: 3 })).slice(0, 8);

/**
 * Trang kết quả đầy đủ (chỉ gọi khi bấm Enter): tầng 1 + tầng 2 ngữ nghĩa (mọi user; AI chưa cấu hình / lỗi → chỉ tầng 1),
 * top result (+ bài / playlist "Featuring" nếu top là nghệ sĩ) và gợi ý "Did you mean".
 */
export async function search(query: string) {
  const sb = await supabaseServer();
  const ranked = await findRanked(query, DEFAULT_LIMITS, sb);
  const hits = ((await semanticMerge(query, ranked, sb)) ?? ranked).map((r) => r.hit);

  // kết quả đầu: nếu là nghệ sĩ thì lấy thêm bài để phát + playlist "Featuring"
  const top = hits[0];
  const [topTracks, featuring, didYouMean] = await Promise.all([
    top?.kind === "artist" ? listArtistTracks(top.id, top.title) : Promise.resolve(top?.track ? [top.track] : []),
    top?.kind === "artist" ? listFeaturingPlaylists(top.id) : Promise.resolve([]),
    wantsCorrection(ranked) ? suggestCorrection(sb, query) : Promise.resolve(null),
  ]);

  return { hits, top, topTracks, featuring, didYouMean };
}

/** Tên bài / nghệ sĩ gần nhất theo trigram cho "Did you mean"; lỗi (chưa chạy 0011) hoặc không có → null. */
async function suggestCorrection(sb: Awaited<ReturnType<typeof supabaseServer>>, query: string): Promise<string | null> {
  const { data, error } = await sb.rpc("suggest_correction", { p_q: query });
  if (error) return null;
  return (data as { name: string }[] | null)?.[0]?.name ?? null;
}
