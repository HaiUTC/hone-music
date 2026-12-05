import type { SupabaseClient } from "@supabase/supabase-js";
import { bucketFor, type Bucket } from "../stats-range";
import { delta, completionRate, type Delta } from "./delta";
import { comparisonRanges } from "./range-param";

/** Tổng quan thống kê cho admin: các ô số (kèm so kỳ trước), chuỗi theo ngày, bảng xếp hạng. Chỉ admin gọi được (RPC `stats_*` tự kiểm `is_admin()`). */
export type Card = { key: "plays" | "listeners" | "shares" | "skips" | "completion"; label: string; value: number | null; unit?: "%"; delta: Delta | null; goodWhen: "up" | "down" };
export type SeriesPoint = { bucket: string; plays: number; listeners: number; shares: number };
export type TopRow = { id: string; name: string; sub: string | null; plays: number; listeners: number; shares: number };
export type TopKind = "track" | "artist" | "playlist";
export type Overview = {
  days: number; range: { from: string; to: string }; bucket: Bucket;
  cards: Card[]; series: SeriesPoint[]; top: Record<TopKind, TopRow[]>;
  /** false = chưa có lượt nghe / chia sẻ nào trong kỳ (trang hiện lời nhắn thay vì biểu đồ trống) */
  hasData: boolean;
};

const TOP_LIMIT = 10;
const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0)) || 0;
const DELETED = "(deleted)";

async function rpc<T>(sb: SupabaseClient, name: string, args: Record<string, unknown>): Promise<T[]> {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return (Array.isArray(data) ? data : data ? [data] : []) as T[];
}

type OverviewRow = { plays?: unknown; listeners?: unknown; skips?: unknown; completions?: unknown; shares?: unknown };
const totals = (r: OverviewRow | undefined) => ({ plays: num(r?.plays), listeners: num(r?.listeners), skips: num(r?.skips), completions: num(r?.completions), shares: num(r?.shares) });

export async function getOverview(sb: SupabaseClient, days: number, now: Date = new Date()): Promise<Overview> {
  const { cur, prev } = comparisonRanges(days, now);
  const bucket = bucketFor(cur.from, cur.to);
  const top = (entity: TopKind) => rpc<{ id: string; plays: unknown; listeners: unknown; shares: unknown }>(sb, "stats_top", { p_entity: entity, p_from: cur.from, p_to: cur.to, p_limit: TOP_LIMIT });

  const [curRow, prevRow, series, tTracks, tArtists, tPlaylists] = await Promise.all([
    rpc<OverviewRow>(sb, "stats_overview", { p_from: cur.from, p_to: cur.to }),
    rpc<OverviewRow>(sb, "stats_overview", { p_from: prev.from, p_to: prev.to }),
    rpc<{ bucket: string; plays: unknown; listeners: unknown; shares: unknown }>(sb, "stats_series", { p_entity: "all", p_id: null, p_from: cur.from, p_to: cur.to, p_bucket: bucket }),
    top("track"), top("artist"), top("playlist"),
  ]);
  const c = totals(curRow[0]), p = totals(prevRow[0]);

  // tên: bài (+ nghệ sĩ của bài), nghệ sĩ, playlist
  const trackIds = tTracks.map((r) => r.id), playlistIds = tPlaylists.map((r) => r.id);
  const [tracks, playlists] = await Promise.all([
    trackIds.length ? sb.from("tracks").select("id,title,artist_id").in("id", trackIds) : Promise.resolve({ data: [] as { id: string; title: string; artist_id: string | null }[], error: null }),
    playlistIds.length ? sb.from("playlists").select("id,name").in("id", playlistIds) : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
  ]);
  if (tracks.error) throw new Error(`tracks: ${tracks.error.message}`);
  if (playlists.error) throw new Error(`playlists: ${playlists.error.message}`);
  const artistIds = [...new Set([...tArtists.map((r) => r.id), ...(tracks.data ?? []).map((t) => t.artist_id).filter((x): x is string => !!x)])];
  const artists = artistIds.length ? await sb.from("artists").select("id,name").in("id", artistIds) : { data: [] as { id: string; name: string }[], error: null };
  if (artists.error) throw new Error(`artists: ${artists.error.message}`);

  const artistName = new Map((artists.data ?? []).map((a) => [a.id, a.name]));
  const trackInfo = new Map((tracks.data ?? []).map((t) => [t.id, t]));
  const playlistName = new Map((playlists.data ?? []).map((x) => [x.id, x.name]));
  const stats = (r: { plays: unknown; listeners: unknown; shares: unknown }) => ({ plays: num(r.plays), listeners: num(r.listeners), shares: num(r.shares) });

  const sessions = c.plays + c.skips; // phiên đáng kể = lượt được tính + lượt bị bỏ qua
  const cards: Card[] = [
    { key: "plays", label: "Plays", value: c.plays, delta: delta(c.plays, p.plays), goodWhen: "up" },
    { key: "listeners", label: "Listeners", value: c.listeners, delta: delta(c.listeners, p.listeners), goodWhen: "up" },
    { key: "shares", label: "Shares", value: c.shares, delta: delta(c.shares, p.shares), goodWhen: "up" },
    { key: "skips", label: "Skips", value: c.skips, delta: delta(c.skips, p.skips), goodWhen: "down" },
    { key: "completion", label: "Finished songs", value: completionRate(c.completions, sessions), unit: "%", delta: null, goodWhen: "up" } // tỉ lệ %: không so kỳ trước (tránh nhầm giữa "%" và "điểm %"),
  ];

  return {
    days, range: cur, bucket, cards,
    series: series.map((s) => ({ bucket: s.bucket, ...stats(s) })),
    top: {
      track: tTracks.map((r) => { const t = trackInfo.get(r.id); return { id: r.id, name: t?.title ?? DELETED, sub: t?.artist_id ? artistName.get(t.artist_id) ?? null : null, ...stats(r) }; }),
      artist: tArtists.map((r) => ({ id: r.id, name: artistName.get(r.id) ?? DELETED, sub: null, ...stats(r) })),
      playlist: tPlaylists.map((r) => ({ id: r.id, name: playlistName.get(r.id) ?? DELETED, sub: null, ...stats(r) })),
    },
    hasData: c.plays + c.skips + c.shares + c.completions > 0,
  };
}
