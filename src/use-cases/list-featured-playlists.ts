import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { FEATURED_SELECT, featuredImageKey, type FeaturedRow } from "@/use-cases/featured-cover";

export type FeaturedPlaylist = { id: string; name: string; image: string | null };

export async function listFeaturedPlaylists(): Promise<FeaturedPlaylist[]> {
  const { data } = await (await supabaseServer())
    .from("playlists").select(FEATURED_SELECT).eq("is_featured", true).order("created_at", { ascending: false }).limit(20)
    .order("added_at", { referencedTable: "playlist_tracks" }).limit(1, { referencedTable: "playlist_tracks" });
  return (data ?? []).map((p) => ({ id: p.id, name: p.name, image: mediaUrl(featuredImageKey(p as unknown as FeaturedRow)) }));
}
