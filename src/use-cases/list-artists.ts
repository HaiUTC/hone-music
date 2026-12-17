import { supabaseServer } from "@/infra/supabase/server";
import type { Artist } from "@/domain/types";

/** Nghệ sĩ mới nhất trước; `exceptId` để loại nghệ sĩ đang xem. */
export async function listArtists(exceptId?: string): Promise<Artist[]> {
  let q = (await supabaseServer()).from("artists").select("id,name,bio,image_key").order("created_at", { ascending: false }).limit(20);
  if (exceptId) q = q.neq("id", exceptId);
  const { data } = await q;
  return data ?? [];
}

export type RegionArtist = { id: string; name: string; image_key: string | null; region: string };

/** Mọi nghệ sĩ kèm quốc tịch, xếp theo tên (trang "Show all"). */
export async function listAllArtists(): Promise<RegionArtist[]> {
  const { data } = await (await supabaseServer()).from("artists").select("id,name,image_key,region").order("name").limit(1000);
  return data ?? [];
}
