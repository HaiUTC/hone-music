/** Đọc gu của MỘT người từ chính dữ liệu của họ (likes, lượt nghe 90 ngày, follow). Client của user → RLS: không đọc được dữ liệu người khác. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { mixVectors } from "./mix-vector";
import { loadEmbeddings } from "./queue-data";
import { MIX } from "./mix-kind";
import { TASTE, tasteWeights } from "./taste-weights";

/** Chỉ bấy nhiêu bài (trọng số lớn nhất) được tải embedding để tính vector gu tổng. */
export const TASTE_VECTOR_MAX = 40;
const LIKES_MAX = 150; // giữ URL của truy vấn `.in()` phía sau ngắn
const DAY_MS = 86_400_000;

export type Taste = {
  /** Bài đã thích, mới thích nhất trước. */
  likedIds: string[];
  /** Nghệ sĩ của bài đã thích + nghệ sĩ đang follow. */
  familiarArtists: Set<string>;
  /** Bài đã có lượt nghe trong `MIX.freshDays` ngày gần nhất. */
  playedIds: Set<string>;
  /** Vector gu tổng (có trọng số); null = chưa đủ tín hiệu / bài chưa có embedding. */
  vector: number[] | null;
};

const ok = <T extends { error: { message: string } | null }>(what: string, r: T): T => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r;
};

export async function loadTaste(sb: SupabaseClient, userId: string, model: string, now = new Date()): Promise<Taste> {
  const since = new Date(now.getTime() - TASTE.windowDays * DAY_MS).toISOString();
  const [likes, plays, follows] = await Promise.all([
    sb.from("likes").select("track_id,created_at,tracks(artist_id)").eq("user_id", userId).order("created_at", { ascending: false }).limit(LIKES_MAX),
    sb.from("play_events").select("track_id,played_ms,completed,counted,created_at").eq("user_id", userId).gte("created_at", since).limit(2000),
    sb.from("artist_follows").select("artist_id").eq("user_id", userId),
  ]);
  ok("likes", likes); ok("play_events", plays); ok("artist_follows", follows);

  const followedArtists = (follows.data ?? []).map((f) => f.artist_id as string);
  const { data: followedTracks } = followedArtists.length
    ? ok("tracks", await sb.from("tracks").select("id").in("artist_id", followedArtists).limit(300))
    : { data: [] as { id: string }[] };

  const likeRows = (likes.data ?? []) as unknown as { track_id: string; created_at: string; tracks: { artist_id: string | null } | { artist_id: string | null }[] | null }[];
  const familiarArtists = new Set(followedArtists);
  for (const l of likeRows) {
    const a = (Array.isArray(l.tracks) ? l.tracks[0] : l.tracks)?.artist_id;
    if (a) familiarArtists.add(a);
  }

  const playRows = (plays.data ?? []).map((p) => ({ trackId: p.track_id as string, playedMs: p.played_ms as number, completed: !!p.completed, counted: !!p.counted, createdAt: p.created_at as string }));
  const freshSince = now.getTime() - MIX.freshDays * DAY_MS;
  const playedIds = new Set(playRows.filter((p) => Date.parse(p.createdAt) >= freshSince).map((p) => p.trackId));

  const weights = tasteWeights({
    likes: likeRows.map((l) => ({ trackId: l.track_id, createdAt: l.created_at })),
    plays: playRows,
    followedTrackIds: (followedTracks ?? []).map((t) => t.id as string),
  }, now);
  const top = [...weights.entries()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, TASTE_VECTOR_MAX);
  const emb = await loadEmbeddings(sb, top.map(([id]) => id), model);
  const vector = mixVectors(top.flatMap(([id, w]) => (emb.has(id) ? [{ vec: emb.get(id)!, w }] : [])));

  return { likedIds: likeRows.map((l) => l.track_id), familiarArtists, playedIds, vector };
}
