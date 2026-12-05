import type { SupabaseClient } from "@supabase/supabase-js";
import { bucketFor, type Bucket } from "../stats-range";
import { comparisonRanges } from "./range-param";
import type { SeriesPoint, TopKind } from "./get-overview";

/** Thống kê theo thời gian của MỘT bài / nghệ sĩ / playlist. Không tồn tại → null (trang trả 404). */
export type EntityStats = {
  kind: TopKind; id: string; name: string; sub: string | null;
  days: number; range: { from: string; to: string }; bucket: Bucket;
  series: SeriesPoint[];
  totals: { plays: number; shares: number; peak: { bucket: string; plays: number } | null };
};

export const isKind = (v: unknown): v is TopKind => v === "track" || v === "artist" || v === "playlist";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0)) || 0;

async function nameOf(sb: SupabaseClient, kind: TopKind, id: string): Promise<{ name: string; sub: string | null } | null> {
  if (kind === "track") {
    const t = await sb.from("tracks").select("title,artist_id").eq("id", id).maybeSingle();
    if (t.error) throw new Error(`tracks: ${t.error.message}`);
    if (!t.data) return null;
    let sub: string | null = null;
    if (t.data.artist_id) {
      const a = await sb.from("artists").select("name").eq("id", t.data.artist_id).maybeSingle();
      if (a.error) throw new Error(`artists: ${a.error.message}`);
      sub = (a.data?.name as string | undefined) ?? null;
    }
    return { name: t.data.title as string, sub };
  }
  const table = kind === "artist" ? "artists" : "playlists";
  const r = await sb.from(table).select("name").eq("id", id).maybeSingle();
  if (r.error) throw new Error(`${table}: ${r.error.message}`);
  return r.data ? { name: r.data.name as string, sub: null } : null;
}

export async function getEntityStats(sb: SupabaseClient, kind: TopKind, id: string, days: number, now: Date = new Date()): Promise<EntityStats | null> {
  if (!isKind(kind)) throw new Error("invalid entity");
  if (!isUuid(id)) return null;
  const who = await nameOf(sb, kind, id);
  if (!who) return null;
  const { cur } = comparisonRanges(days, now);
  const bucket = bucketFor(cur.from, cur.to);
  const { data, error } = await sb.rpc("stats_series", { p_entity: kind, p_id: id, p_from: cur.from, p_to: cur.to, p_bucket: bucket });
  if (error) throw new Error(`stats_series: ${error.message}`);
  const series: SeriesPoint[] = ((data ?? []) as { bucket: string; plays: unknown; listeners: unknown; shares: unknown }[]).map((r) => ({ bucket: r.bucket, plays: num(r.plays), listeners: num(r.listeners), shares: num(r.shares) }));
  let peak: EntityStats["totals"]["peak"] = null;
  for (const s of series) if (s.plays > 0 && (!peak || s.plays > peak.plays)) peak = { bucket: s.bucket, plays: s.plays };
  return { kind, id, ...who, days, range: cur, bucket, series, totals: { plays: series.reduce((t, s) => t + s.plays, 0), shares: series.reduce((t, s) => t + s.shares, 0), peak } };
}
