import { supabaseServer } from "@/infra/supabase/server";
import { resolveTracks, TRACK_JOIN_COLUMNS, type TrackJoin } from "@/use-cases/to-list-track";

/** Bài mới thêm của app, mới nhất trước. */
export async function listNewSongs(limit: number) {
  const sb = await supabaseServer();
  const { data } = await sb.from("tracks").select(TRACK_JOIN_COLUMNS).eq("source", "manual").order("created_at", { ascending: false }).limit(limit);
  return resolveTracks(sb, (data ?? []) as unknown as TrackJoin[]);
}
