import { supabaseServer } from "@/infra/supabase/server";
import { listArtistTracks } from "@/use-cases/list-artist-tracks";

/** Các bài của một nghệ sĩ, sẵn sàng đưa vào player ([] nếu không có nghệ sĩ). */
export async function getArtistQueue(id: string) {
  const { data } = await (await supabaseServer()).from("artists").select("name").eq("id", id).maybeSingle();
  return data ? listArtistTracks(id, data.name) : [];
}
