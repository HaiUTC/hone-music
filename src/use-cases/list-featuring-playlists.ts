import { supabaseServer } from "@/infra/supabase/server";

/** Playlist admin chia sẻ (is_featured) có chứa ít nhất một bài của nghệ sĩ. */
export async function listFeaturingPlaylists(artistId: string) {
  const { data } = await (await supabaseServer())
    .from("playlists").select("id,name,playlist_tracks!inner(tracks!inner(artist_id))")
    .eq("is_featured", true).eq("playlist_tracks.tracks.artist_id", artistId).limit(20);
  return (data ?? []).map((p) => ({ id: p.id as string, name: p.name as string }));
}
