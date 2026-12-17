import type { SupabaseClient } from "@supabase/supabase-js";
import { mediaUrl } from "@/infra/media";
import { isRadioColor, type RadioCard } from "@/use-cases/radios";

type One<T> = T | T[] | null | undefined;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
type Artist = { name: string; image_key: string | null };
type RadioRow = { artist_id: string; color: string; artists: One<Artist> };
type TrackArtist = { id: string; artist_id: string | null; artists: One<Artist> };

/** Các radio admin đã bật (hoặc chỉ của một nghệ sĩ) kèm thứ tự bài. Lỗi (vd. chưa chạy migration 0022) → []. */
export async function listRadios(sb: SupabaseClient, artistId?: string): Promise<(RadioCard & { trackIds: string[] })[]> {
  const query = sb.from("radios").select("artist_id,color,artists(name,image_key)").order("created_at").limit(20);
  const { data, error } = await (artistId ? query.eq("artist_id", artistId) : query);
  if (error) return [];
  return Promise.all(((data ?? []) as unknown as RadioRow[]).map(async (r) => {
    const ranked = await sb.rpc("radio_tracks", { p_artist: r.artist_id });
    const trackIds = ((ranked.data ?? []) as { track_id: string; pos: number }[]).sort((a, b) => a.pos - b.pos).map((x) => x.track_id);
    const found = trackIds.length ? await sb.from("tracks").select("id,artist_id,artists(name,image_key)").in("id", trackIds) : { data: [] };
    const byId = new Map(((found.data ?? []) as unknown as TrackArtist[]).map((t) => [t.id, t]));
    const others = new Map<string, Artist>();
    for (const id of trackIds) {
      const t = byId.get(id);
      const a = one(t?.artists);
      if (t?.artist_id && t.artist_id !== r.artist_id && a && !others.has(t.artist_id)) others.set(t.artist_id, a);
    }
    const seed = one(r.artists);
    return {
      artistId: r.artist_id,
      name: seed?.name ?? "",
      color: isRadioColor(r.color) ? r.color : "orange",
      image: mediaUrl(seed?.image_key),
      sides: [...others.values()].slice(0, 2).map((a) => mediaUrl(a.image_key)),
      others: [...others.values()].map((a) => a.name),
      trackIds,
    };
  }));
}
