import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { listArtists } from "@/use-cases/list-artists";
import { listFeaturingPlaylists } from "@/use-cases/list-featuring-playlists";
import { TRACK_COLUMNS, toListTrack, type TrackRow } from "@/use-cases/to-list-track";

export async function getArtistPage(id: string) {
  const sb = await supabaseServer();
  const { data: artist } = await sb.from("artists").select("id,name,bio,image_key").eq("id", id).maybeSingle();
  if (!artist) return null;

  const [{ data: tracks }, discovered, others] = await Promise.all([
    sb.from("tracks").select(TRACK_COLUMNS).eq("artist_id", id).order("created_at", { ascending: false }),
    listFeaturingPlaylists(id),
    listArtists(id),
  ]);

  return {
    name: artist.name,
    bio: artist.bio,
    image: mediaUrl(artist.image_key),
    tracks: ((tracks ?? []) as TrackRow[]).map((t) => toListTrack(t, artist.name, `/artist/${id}`)),
    discovered,
    others,
  };
}
