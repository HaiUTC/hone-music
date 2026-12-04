import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { listArtists } from "@/use-cases/list-artists";
import { listFeaturingPlaylists } from "@/use-cases/list-featuring-playlists";
import { TRACK_COLUMNS, toListTrack, type TrackRow } from "@/use-cases/to-list-track";

export async function getArtistPage(id: string) {
  const sb = await supabaseServer();
  const { data: artist } = await sb.from("artists").select("id,name,bio,image_key,cover_key,about_key").eq("id", id).maybeSingle();
  if (!artist) return null;

  const { data: { user } } = await sb.auth.getUser();
  const [{ data: tracks }, discovered, others, { data: follow }] = await Promise.all([
    sb.from("tracks").select(TRACK_COLUMNS).eq("artist_id", id).order("created_at", { ascending: false }),
    listFeaturingPlaylists(id),
    listArtists(id),
    user ? sb.from("artist_follows").select("artist_id").eq("user_id", user.id).eq("artist_id", id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  return {
    id: artist.id as string,
    name: artist.name,
    bio: artist.bio,
    image: mediaUrl(artist.image_key),
    /** ảnh banner đầu trang / ảnh nền khối About (chưa có thì dùng avatar) */
    cover: mediaUrl(artist.cover_key),
    about: mediaUrl(artist.about_key),
    following: !!follow,
    canFollow: !!user,
    tracks: ((tracks ?? []) as TrackRow[]).map((t) => toListTrack(t, artist.name, `/artist/${id}`)),
    discovered,
    others,
  };
}
