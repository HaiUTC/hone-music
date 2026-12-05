/** Daily Mix + Discover (Premium). Không gọi AI: dùng vector đã lưu. Tính khi xem, không lưu bền. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ListTrack } from "@/domain/types";
import { resolveTracks, TRACK_JOIN_COLUMNS, type TrackJoin } from "@/use-cases/to-list-track";
import type { Mood } from "@/use-cases/ai-constants";
import { dayKey, seedFor } from "./daily-seed";
import { pickMix, type MixCand } from "./daily-mix-pick";
import { loadTaste, type Taste } from "./load-taste";
import { clusterByMood } from "./mix-clusters";
import { mixVectors } from "./mix-vector";
import { dailyKind, DISCOVER_KIND, MIX } from "./mix-kind";
import { loadEmbeddings, loadRows, loadTags, matchTracks } from "./queue-data";
import { describeArtists } from "./release-radar";

export type Mix = { kind: string; title: string; description: string; mood: Mood | null; tracks: ListTrack[]; artists: string[] };
type Deps = { model: string; now?: Date };

const nameOf = (r: TrackJoin) => (Array.isArray(r.artists) ? r.artists[0]?.name : r.artists?.name) ?? "";

/** Id đã chọn (theo thứ tự) → Mix; thiếu hàng (RLS giấu) thì bỏ. */
async function toMix(sb: SupabaseClient, base: { kind: string; title: string; mood: Mood | null }, ids: string[], rows: Map<string, TrackJoin>): Promise<Mix> {
  const picked = ids.flatMap((id) => rows.get(id) ?? []);
  const artists = picked.map(nameOf).filter(Boolean);
  return { ...base, description: describeArtists(artists), artists, tracks: await resolveTracks(sb, picked) };
}

/**
 * Tất cả mix của user, theo thứ tự: Daily Mix (mỗi cụm mood của bài đã thích một mix, tối đa 4, đánh số sau khi bỏ mix quá ngắn) rồi Discover.
 * Mix < 5 bài không có mặt. Chưa thích bài nào / chưa có embedding → không có Daily Mix; Discover vẫn chạy (bài chưa nghe, mới nhất).
 */
export async function buildMixes(sb: SupabaseClient, userId: string, deps: Deps): Promise<Mix[]> {
  const now = deps.now ?? new Date();
  const day = dayKey(now);
  const taste = await loadTaste(sb, userId, deps.model, now);
  const liked = new Set(taste.likedIds);
  const out: Mix[] = [];

  // ── Daily Mix: một mix cho mỗi cụm mood của bài đã thích
  const tags = await loadTags(sb, taste.likedIds);
  const clusters = clusterByMood(taste.likedIds.map((id) => ({ id, moods: tags.get(id)?.moods ?? [] })), { minSize: MIX.clusterMin, maxClusters: MIX.maxDaily });
  for (const cluster of clusters) {
    const seeds = cluster.ids.slice(0, MIX.likesPerCluster);
    const emb = await loadEmbeddings(sb, seeds, deps.model);
    const centroid = mixVectors(seeds.flatMap((id) => (emb.has(id) ? [{ vec: emb.get(id)!, w: 1 }] : [])));
    if (!centroid) continue;
    const cands = await matchTracks(sb, centroid, deps.model, MIX.candidates, []);
    const rows = new Map((await loadRows(sb, cands.map((c) => c.id))).map((r) => [r.id, r]));
    const ids = pickMix(
      cands.filter((c) => rows.has(c.id)).map((c): MixCand => ({ id: c.id, artistId: rows.get(c.id)!.artist_id, similarity: c.similarity })),
      { liked, played: taste.playedIds, familiarArtists: taste.familiarArtists, seed: seedFor(userId, day, cluster.name) },
    );
    if (ids.length < MIX.minTracks) continue;
    out.push(await toMix(sb, { kind: dailyKind(out.length), title: cluster.name, mood: cluster.mood }, ids, rows));
  }

  // ── Discover: bài CHƯA nghe / chưa thích
  const discover = await buildDiscover(sb, userId, taste, liked, day, deps);
  if (discover) out.push(discover);
  return out;
}

async function buildDiscover(sb: SupabaseClient, userId: string, taste: Taste, liked: Set<string>, day: string, deps: Deps): Promise<Mix | null> {
  const seen = new Set<string>([...liked, ...taste.playedIds]);
  const cands: MixCand[] = [];
  const rows = new Map<string, TrackJoin>();
  const take = (rs: TrackJoin[]) => rs.forEach((r) => rows.set(r.id, r));

  if (taste.vector) {
    const near = await matchTracks(sb, taste.vector, deps.model, MIX.candidates, [...seen]);
    take(await loadRows(sb, near.map((c) => c.id)));
    cands.push(...near.filter((c) => rows.has(c.id)).map((c): MixCand => ({ id: c.id, artistId: rows.get(c.id)!.artist_id, similarity: c.similarity })));
  }
  if (cands.length < MIX.limit) {
    // chưa có gu (cold start) / bài chưa có embedding: bài mới nhất chưa nghe, độ giống 0 → thứ tự do hạt giống + trần nghệ sĩ
    const { data, error } = await sb.from("tracks").select(TRACK_JOIN_COLUMNS).order("created_at", { ascending: false }).limit(MIX.candidates);
    if (error) throw new Error(`tracks: ${error.message}`);
    const have = new Set(cands.map((c) => c.id));
    const fresh = ((data ?? []) as unknown as TrackJoin[]).filter((r) => r.artist_id && !seen.has(r.id) && !have.has(r.id));
    take(fresh);
    cands.push(...fresh.map((r): MixCand => ({ id: r.id, artistId: r.artist_id, similarity: 0 })));
  }
  const ids = pickMix(cands, { liked: new Set(), played: new Set(), familiarArtists: new Set(), seed: seedFor(userId, day, DISCOVER_KIND) });
  return ids.length < MIX.minTracks ? null : toMix(sb, { kind: DISCOVER_KIND, title: "Discover", mood: null }, ids, rows);
}
