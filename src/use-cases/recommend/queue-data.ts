/** Truy vấn dùng chung của hàng đợi thông minh. Dùng client CỦA USER (RLS luôn áp dụng): bài / tag / embedding người đó không được thấy thì không bao giờ xuất hiện. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ListTrack } from "@/domain/types";
import { EMBED_DIM, MOOD_VOCAB, type Mood } from "@/use-cases/ai-constants";
import { resolveTracks, TRACK_JOIN_COLUMNS, type TrackJoin } from "@/use-cases/to-list-track";
import { arrange, type ArrangeItem } from "./energy-curve";
import type { Shape } from "./mood-map";
import { parseVector, toVectorLiteral } from "./vector-text";

export type Tag = { moods: Mood[]; energy: number | null };
export type Candidate = { id: string; relevance: number };

const check = <T extends { error: { message: string } | null }>(what: string, r: T): T => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r;
};
const uniq = (ids: string[]) => [...new Set(ids)];

/** Embedding (đúng `model`, đủ EMBED_DIM chiều) của các bài. Bài chưa lập chỉ mục / sai chiều → không có trong Map. */
export async function loadEmbeddings(sb: SupabaseClient, ids: string[], model: string): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>();
  const list = uniq(ids);
  if (!list.length) return out;
  const { data } = check("track_embeddings", await sb.from("track_embeddings").select("track_id,embedding").eq("model", model).in("track_id", list));
  for (const r of data ?? []) {
    const v = parseVector(r.embedding);
    if (v && v.length === EMBED_DIM) out.set(r.track_id as string, v);
  }
  return out;
}

/** Mood + energy do AI / admin gắn. Bài chưa gắn tag → không có trong Map. */
export async function loadTags(sb: SupabaseClient, ids: string[]): Promise<Map<string, Tag>> {
  const out = new Map<string, Tag>();
  const list = uniq(ids);
  if (!list.length) return out;
  const { data } = check("track_ai_tags", await sb.from("track_ai_tags").select("track_id,moods,energy").in("track_id", list));
  for (const r of data ?? []) out.set(r.track_id as string, tagOf(r));
  return out;
}

export const tagOf = (r: { moods?: unknown; energy?: unknown }): Tag => ({
  moods: Array.isArray(r.moods) ? (r.moods.filter((m) => (MOOD_VOCAB as readonly string[]).includes(m as string)) as Mood[]) : [],
  energy: typeof r.energy === "number" && Number.isFinite(r.energy) ? r.energy : null,
});

/** Bài user đã nghe (có sự kiện) từ `since` đến nay. Chỉ đọc được sự kiện của chính mình (RLS). */
export async function recentPlayedIds(sb: SupabaseClient, userId: string, since: Date): Promise<Set<string>> {
  const { data } = check("play_events", await sb.from("play_events").select("track_id").eq("user_id", userId).gte("created_at", since.toISOString()).limit(2000));
  return new Set((data ?? []).map((r) => r.track_id as string));
}

/** Hàng bài kèm nghệ sĩ cho các id (RLS tự bỏ bài không xem được). Thứ tự KHÔNG đảm bảo. */
export async function loadRows(sb: SupabaseClient, ids: string[]): Promise<TrackJoin[]> {
  const list = uniq(ids);
  if (!list.length) return [];
  const { data } = check("tracks", await sb.from("tracks").select(TRACK_JOIN_COLUMNS).in("id", list));
  return (data ?? []) as unknown as TrackJoin[];
}

/** Bài gần vector cho trước nhất (RPC `match_tracks`, không gọi AI). */
export async function matchTracks(sb: SupabaseClient, vec: number[], model: string, limit: number, exclude: string[]): Promise<{ id: string; similarity: number }[]> {
  const { data } = check("match_tracks", await sb.rpc("match_tracks", { p_embedding: toVectorLiteral(vec), p_model: model, p_limit: limit, p_exclude: exclude }));
  return ((data ?? []) as { track_id: string; similarity: number }[]).map((r) => ({ id: r.track_id, similarity: r.similarity }));
}

/**
 * Ứng viên (đã chấm `relevance`) → xếp theo đường cong năng lượng → `ListTrack[]` đúng thứ tự xếp.
 * Ứng viên mà user không đọc được (RLS) bị bỏ. `tags` cung cấp energy cho bước xếp.
 */
export async function arrangeToTracks(sb: SupabaseClient, pool: Candidate[], tags: Map<string, Tag>, length: number, shape: Shape): Promise<ListTrack[]> {
  const rows = new Map((await loadRows(sb, pool.map((c) => c.id))).map((r) => [r.id, r]));
  const items: ArrangeItem[] = pool.filter((c) => rows.has(c.id)).map((c) => ({ id: c.id, artistId: rows.get(c.id)!.artist_id, relevance: c.relevance, energy: tags.get(c.id)?.energy ?? null }));
  const picked = arrange(items, length, shape);
  return resolveTracks(sb, picked.map((p) => rows.get(p.id)!));
}
