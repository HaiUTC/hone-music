import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { artistIdFromHref } from "@/use-cases/artist-id";

export type ArtistInfo = { id: string; name: string; bio: string | null; image: string | null };

/** Tên + bio + ảnh nghệ sĩ cho panel Now playing. Id sai định dạng / không có → null. */
export async function getArtistInfo(id: string): Promise<ArtistInfo | null> {
  if (!artistIdFromHref(`/artist/${id}`)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("artists").select("id,name,bio,image_key").eq("id", id).maybeSingle();
  return data ? { id: data.id as string, name: data.name as string, bio: (data.bio as string | null) ?? null, image: mediaUrl(data.image_key as string | null) } : null;
}
