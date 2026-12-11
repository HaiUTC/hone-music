/** Autoplay: bài tiếp theo "giống" bài đang nghe. Không gọi AI (dùng vector đã lưu). */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ListTrack } from "@/domain/types";
import { resolveTracks, TRACK_JOIN_COLUMNS, type TrackJoin } from "@/use-cases/to-list-track";
import { mmr } from "./mmr";
import { mixVectors } from "./mix-vector";
import { loadEmbeddings, loadRows, loadTags, matchTracks, recentPlayedIds } from "./queue-data";
import type { SimilarQuery } from "./queue-input";

export const SIMILAR = {
  /** Trọng số của các bài `seed` (gần nghe nhất trước); bài hiện tại luôn là 1. */
  seedWeights: [0.7, 0.5, 0.35, 0.25],
  candidates: 60,
  /** Bài kế tiếp không lệch năng lượng quá chừng này so với bài hiện tại (khi cả hai có tag). */
  energyDelta: 0.35,
  /** Số ứng viên đưa vào MMR (cần tải embedding từng bài nên giữ nhỏ). */
  poolExtra: 10,
  poolMax: 30,
  recentHours: 24,
  fallbackScan: 60,
} as const;

/**
 * Bài kế tiếp cho `q.track` (tối đa `q.limit`, có thể ít hơn khi catalog nhỏ; không lặp):
 * 1. Vector = bài hiện tại (1) + vài bài vừa nghe (giảm dần) → `match_tracks` 60 ứng viên, đã loại bài hiện tại / `exclude` / bài đã nghe 24h qua.
 * 2. Bỏ bài lệch năng lượng > 0,35; MMR (λ 0,7, ≤ 2 bài / nghệ sĩ).
 * 3. Chưa đủ (bài chưa có embedding, hoặc bài hiện tại chưa có) → bổ sung nhóm dự phòng: bài mới nhất, ưu tiên cùng nghệ sĩ / cùng mood.
 */
export async function similarQueue(sb: SupabaseClient, userId: string, q: SimilarQuery, deps: { model: string; now?: Date }): Promise<ListTrack[]> {
  const now = deps.now ?? new Date();
  const recent = await recentPlayedIds(sb, userId, new Date(now.getTime() - SIMILAR.recentHours * 3_600_000));
  const banned = new Set<string>([q.track, ...q.seed, ...q.exclude, ...recent]);

  const seedIds = [q.track, ...q.seed];
  const [emb, curTags] = await Promise.all([loadEmbeddings(sb, seedIds, deps.model), loadTags(sb, [q.track])]);
  const cur = curTags.get(q.track);
  const vec = mixVectors(seedIds.flatMap((id, i) => (emb.has(id) ? [{ vec: emb.get(id)!, w: i === 0 ? 1 : SIMILAR.seedWeights[i - 1] }] : [])));

  const chosen: ListTrack[] = [];
  const inRpc = new Set<string>(); // đã được tầng vector xét (kể cả bị lọc) → nhóm dự phòng không đưa lại
  if (vec) {
    const cands = await matchTracks(sb, vec, deps.model, SIMILAR.candidates, [...banned]);
    cands.forEach((c) => inRpc.add(c.id));
    const tags = await loadTags(sb, cands.map((c) => c.id));
    const kept = cands.filter((c) => {
      const e = tags.get(c.id)?.energy;
      return cur?.energy == null || e == null || Math.abs(e - cur.energy) <= SIMILAR.energyDelta;
    });
    const pool = kept.slice(0, Math.min(q.limit + SIMILAR.poolExtra, SIMILAR.poolMax));
    const [rows, vecs] = await Promise.all([loadRows(sb, pool.map((c) => c.id)), loadEmbeddings(sb, pool.map((c) => c.id), deps.model)]);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const picked = mmr(
      pool.filter((c) => byId.has(c.id)).map((c) => ({ id: c.id, artistId: byId.get(c.id)!.artist_id, score: c.similarity, vec: vecs.get(c.id) ?? null })),
      { limit: q.limit, fillShort: true },
    );
    chosen.push(...(await resolveTracks(sb, picked.map((p) => byId.get(p.id)!))));
  }

  if (chosen.length < q.limit) chosen.push(...(await fallback(sb, q, banned, inRpc, new Set(chosen.map((t) => t.id)), cur?.moods ?? [], q.limit - chosen.length)));
  return chosen;
}

/** Nhóm dự phòng: bài mới nhất chưa bị loại, điểm = cùng nghệ sĩ (0,5) + trùng mood (0,3); hoà → bài mới hơn trước. */
async function fallback(sb: SupabaseClient, q: SimilarQuery, banned: Set<string>, inRpc: Set<string>, have: Set<string>, curMoods: string[], need: number): Promise<ListTrack[]> {
  const [{ data: cur }, { data }] = await Promise.all([
    sb.from("tracks").select("artist_id").eq("id", q.track).maybeSingle(),
    sb.from("tracks").select(TRACK_JOIN_COLUMNS).order("created_at", { ascending: false }).limit(SIMILAR.fallbackScan),
  ]);
  const rows = ((data ?? []) as unknown as TrackJoin[]).filter((r) => !banned.has(r.id) && !inRpc.has(r.id) && !have.has(r.id));
  if (!rows.length) return [];
  const tags = await loadTags(sb, rows.map((r) => r.id));
  const artist = (cur as { artist_id: string | null } | null)?.artist_id ?? null;
  const score = (r: TrackJoin) => (artist && r.artist_id === artist ? 0.5 : 0) + (tags.get(r.id)?.moods.some((m) => curMoods.includes(m)) ? 0.3 : 0);
  const ranked = rows.map((r, i) => ({ r, i, s: score(r) })).sort((a, b) => b.s - a.s || a.i - b.i);
  return resolveTracks(sb, ranked.slice(0, need).map((x) => x.r));
}
