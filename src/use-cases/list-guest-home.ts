import { mediaUrl } from "@/infra/media";
import { supabaseAdmin } from "@/infra/supabase/server";
import { listRadios } from "@/use-cases/list-radios";
import type { RadioCard } from "@/use-cases/radios";

export type GuestCard = { id: string; title: string; subtitle: string; image: string | null; next: string };
export type GuestHome = { songs: GuestCard[]; artists: GuestCard[]; radios: RadioCard[] };

/**
 * Dữ liệu cho home của khách (chưa đăng nhập). RLS chỉ cho role authenticated đọc nên đọc bằng service role,
 * nhưng chỉ lấy đúng phần công khai: nhạc `manual`, nghệ sĩ, radio. `next` = trang quay lại sau khi đăng nhập.
 */
export async function listGuestHome(): Promise<GuestHome> {
  const sb = supabaseAdmin();
  const [songs, artists, radios] = await Promise.all([
    sb.from("tracks").select("id,title,cover_key,artist_id,artists(name)").eq("source", "manual").order("created_at", { ascending: false }).limit(12),
    sb.from("artists").select("id,name,image_key").order("created_at", { ascending: false }).limit(12),
    listRadios(sb),
  ]);
  return {
    radios,
    songs: (songs.data ?? []).map((t) => {
      const a = Array.isArray(t.artists) ? t.artists[0] : t.artists;
      return { id: t.id, title: t.title, subtitle: a?.name ?? "", image: mediaUrl(t.cover_key), next: t.artist_id ? `/artist/${t.artist_id}` : "/" };
    }),
    artists: (artists.data ?? []).map((a) => ({ id: a.id, title: a.name, subtitle: "Artist", image: mediaUrl(a.image_key), next: `/artist/${a.id}` })),
  };
}
