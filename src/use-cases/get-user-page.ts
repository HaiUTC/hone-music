import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { TRACK_COLUMNS, toListTrack, type TrackRow } from "@/use-cases/to-list-track";

/** Trang profile user: các bài công khai (RLS tự ẩn bài private của người khác). */
export async function getUserPage(id: string) {
  const sb = await supabaseServer();
  const { data: p } = await sb.from("public_profiles").select("id,display_name,avatar_key,is_hone").eq("id", id).maybeSingle();
  if (!p) return null;
  const { data } = await sb.from("tracks").select(TRACK_COLUMNS).eq("owner_id", id).order("created_at", { ascending: false });
  return { name: p.display_name, image: mediaUrl(p.avatar_key), hone: !!p.is_hone, tracks: ((data ?? []) as TrackRow[]).map((t) => toListTrack(t, p.display_name, `/user/${id}`)) };
}
