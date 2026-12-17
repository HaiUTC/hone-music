import type { SupabaseClient } from "@supabase/supabase-js";
import { mediaUrl } from "@/infra/media";
import { pickSeeds, radioColor, type RadioCard, type SeedArtist } from "@/use-cases/radios";

type One<T> = T | T[] | null | undefined;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
type Artist = { name: string; image_key: string | null };
type Seed = SeedArtist & { image_key: string | null };
type TrackArtist = { id: string; artist_id: string | null; artists: One<Artist> };
export type Radio = RadioCard & { trackIds: string[] };

/** Lượt nghe 7 ngày qua của từng nghệ sĩ, cộng từ hai bảng xếp hạng tuần (hàm DB đọc được lượt nghe của mọi người). Lỗi → rỗng. */
async function weeklyPlays(sb: SupabaseClient): Promise<Map<string, number>> {
  const charts = await Promise.all(["global", "vn"].map((r) => sb.rpc("chart_tracks", { p_period: "week", p_region: r })));
  const rows = charts.flatMap((c) => (c.data ?? []) as { track_id: string; plays: number }[]);
  const plays = new Map<string, number>();
  if (!rows.length) return plays;
  const { data } = await sb.from("tracks").select("id,artist_id").in("id", rows.map((r) => r.track_id));
  const artistOf = new Map((data ?? []).map((t) => [t.id as string, t.artist_id as string | null]));
  for (const r of rows) {
    const a = artistOf.get(r.track_id);
    if (a) plays.set(a, (plays.get(a) ?? 0) + Number(r.plays));
  }
  return plays;
}

async function seedArtists(sb: SupabaseClient): Promise<Seed[]> {
  const { data, error } = await sb.from("artists").select("id,name,region,image_key,tracks(count)").limit(1000);
  if (error) return [];
  return (data ?? []).map((a) => ({
    id: a.id as string, name: a.name as string, region: a.region as string, image_key: a.image_key as string | null,
    songs: (a.tracks as { count: number }[])[0]?.count ?? 0,
  }));
}

/** Radio của một nghệ sĩ: thứ tự bài + những nghệ sĩ góp mặt. */
async function buildRadio(sb: SupabaseClient, seed: Seed): Promise<Radio> {
  const ranked = await sb.rpc("radio_tracks", { p_artist: seed.id });
  const trackIds = ((ranked.data ?? []) as { track_id: string; pos: number }[]).sort((a, b) => a.pos - b.pos).map((x) => x.track_id);
  const found = trackIds.length ? await sb.from("tracks").select("id,artist_id,artists(name,image_key)").in("id", trackIds) : { data: [] };
  const byId = new Map(((found.data ?? []) as unknown as TrackArtist[]).map((t) => [t.id, t]));
  const others = new Map<string, Artist>();
  for (const id of trackIds) {
    const t = byId.get(id);
    const a = one(t?.artists);
    if (t?.artist_id && t.artist_id !== seed.id && a && !others.has(t.artist_id)) others.set(t.artist_id, a);
  }
  return {
    artistId: seed.id,
    name: seed.name,
    color: radioColor(seed.id),
    image: mediaUrl(seed.image_key),
    sides: [...others.values()].slice(0, 2).map((a) => mediaUrl(a.image_key)),
    others: [...others.values()].map((a) => a.name),
    trackIds,
  };
}

/** Radio tự sinh cho các nghệ sĩ được nghe nhiều nhất. */
export async function listRadios(sb: SupabaseClient, limit?: number): Promise<Radio[]> {
  const [artists, plays] = await Promise.all([seedArtists(sb), weeklyPlays(sb)]);
  return Promise.all(pickSeeds(artists, plays, limit).map((a) => buildRadio(sb, a)));
}

/** Radio của đúng một nghệ sĩ (null nếu không có nghệ sĩ này hoặc họ chưa có bài). */
export async function findRadio(sb: SupabaseClient, artistId: string): Promise<Radio | null> {
  const seed = (await seedArtists(sb)).find((a) => a.id === artistId && a.songs > 0);
  return seed ? buildRadio(sb, seed) : null;
}
