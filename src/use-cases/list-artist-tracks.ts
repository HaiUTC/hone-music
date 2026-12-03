import { supabaseServer } from "@/infra/supabase/server";
import { TRACK_COLUMNS, toListTrack, type TrackRow } from "@/use-cases/to-list-track";

export async function listArtistTracks(id: string, name: string, limit = 50) {
  const { data } = await (await supabaseServer()).from("tracks").select(TRACK_COLUMNS).eq("artist_id", id).order("created_at", { ascending: false }).limit(limit);
  return ((data ?? []) as TrackRow[]).map((t) => toListTrack(t, name, `/artist/${id}`));
}
