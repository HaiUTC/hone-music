import { mediaUrl } from "@/infra/media";
import { supabaseAdmin } from "@/infra/supabase/server";
import type { Chart } from "@/use-cases/charts";
import { FEATURED_SELECT, featuredImageKey, type FeaturedRow } from "@/use-cases/featured-cover";
import { listCharts } from "@/use-cases/list-charts";
import { listRadios } from "@/use-cases/list-radios";
import type { RadioCard } from "@/use-cases/radios";

export type GuestCard = { id: string; title: string; subtitle: string; image: string | null; next: string };
export type GuestHome = { songs: GuestCard[]; artists: GuestCard[]; playlists: GuestCard[]; charts: Chart[]; radios: RadioCard[] };

/**
 * Dữ liệu cho home của khách (chưa đăng nhập). RLS chỉ cho role authenticated đọc nên đọc bằng service role,
 * nhưng chỉ lấy đúng phần công khai: nhạc `manual`, nghệ sĩ, playlist `is_featured`. `next` = trang quay lại sau khi đăng nhập.
 */
export async function listGuestHome(): Promise<GuestHome> {
  const sb = supabaseAdmin();
  const [songs, artists, playlists, charts, radios] = await Promise.all([
    sb.from("tracks").select("id,title,cover_key,artist_id,artists(name)").eq("source", "manual").order("created_at", { ascending: false }).limit(12),
    sb.from("artists").select("id,name,image_key").order("created_at", { ascending: false }).limit(12),
    sb.from("playlists").select(FEATURED_SELECT).eq("is_featured", true).order("created_at", { ascending: false }).limit(12)
      .order("added_at", { referencedTable: "playlist_tracks" }).limit(1, { referencedTable: "playlist_tracks" }),
    listCharts(sb),
    listRadios(sb),
  ]);
  return {
    charts,
    radios,
    songs: (songs.data ?? []).map((t) => {
      const a = Array.isArray(t.artists) ? t.artists[0] : t.artists;
      return { id: t.id, title: t.title, subtitle: a?.name ?? "", image: mediaUrl(t.cover_key), next: t.artist_id ? `/artist/${t.artist_id}` : "/" };
    }),
    artists: (artists.data ?? []).map((a) => ({ id: a.id, title: a.name, subtitle: "Artist", image: mediaUrl(a.image_key), next: `/artist/${a.id}` })),
    playlists: (playlists.data ?? []).map((p) => ({ id: p.id, title: p.name, subtitle: "Playlist", image: mediaUrl(featuredImageKey(p as unknown as FeaturedRow)), next: `/playlist/${p.id}` })),
  };
}
