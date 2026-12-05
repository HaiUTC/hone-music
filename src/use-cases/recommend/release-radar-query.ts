import type { SupabaseClient } from "@supabase/supabase-js";
import type { ListTrack } from "@/domain/types";
import { pickRadar, RADAR, type RadarPick } from "./release-radar";
import { resolveTracks, TRACK_JOIN_COLUMNS, type TrackJoin } from "@/use-cases/to-list-track";

export type ReleaseRadar = { source: RadarPick["source"]; tracks: ListTrack[]; /** tên nghệ sĩ theo thứ tự xuất hiện, để viết mô tả */ artists: string[] };

/** Release Radar của `userId`. Dùng client CỦA USER (RLS: chỉ bài đọc được). Không gọi AI, không cần Premium. */
export async function releaseRadarFor(sb: SupabaseClient, userId: string, now = new Date()): Promise<ReleaseRadar> {
  const [follows, tracks] = await Promise.all([
    sb.from("artist_follows").select("artist_id").eq("user_id", userId),
    sb.from("tracks").select(`${TRACK_JOIN_COLUMNS},created_at`).order("created_at", { ascending: false }).limit(RADAR.scan),
  ]);
  if (follows.error) throw new Error(`artist_follows: ${follows.error.message}`);
  if (tracks.error) throw new Error(`tracks: ${tracks.error.message}`);
  const rows = (tracks.data ?? []) as unknown as (TrackJoin & { created_at: string })[];
  const pick = pickRadar(rows.map((r) => ({ id: r.id, artistId: r.artist_id, createdAt: r.created_at })), (follows.data ?? []).map((f) => f.artist_id as string), now);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const picked = pick.ids.map((id) => byId.get(id)!);
  const name = (r: TrackJoin) => (Array.isArray(r.artists) ? r.artists[0]?.name : r.artists?.name) ?? "";
  return { source: pick.source, tracks: await resolveTracks(sb, picked), artists: picked.map(name).filter(Boolean) };
}
