import { supabaseServer } from "@/infra/supabase/server";
import type { Playlist } from "@/domain/types";

export async function listFeaturedPlaylists(): Promise<Pick<Playlist, "id" | "name">[]> {
  const { data } = await (await supabaseServer()).from("playlists").select("id,name").eq("is_featured", true).order("created_at", { ascending: false }).limit(20);
  return data ?? [];
}
