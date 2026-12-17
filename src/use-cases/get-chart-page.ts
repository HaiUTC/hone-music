import { supabaseServer } from "@/infra/supabase/server";
import { findKind } from "@/use-cases/charts";
import { listCharts } from "@/use-cases/list-charts";
import { resolveTracks, TRACK_JOIN_COLUMNS, type TrackJoin } from "@/use-cases/to-list-track";

/** Dữ liệu trang bảng xếp hạng (null nếu slug lạ hoặc admin chưa bật bảng này). Bài xếp theo lượt nghe, cao nhất trước. */
export async function getChartPage(slug: string) {
  const kind = findKind(slug);
  if (!kind) return null;
  const sb = await supabaseServer();
  const chart = (await listCharts(sb)).find((c) => c.period === kind.period && c.region === kind.region);
  if (!chart) return null;

  const ranked = await sb.rpc("chart_tracks", { p_period: chart.period, p_region: chart.region });
  if (ranked.error) throw new Error(`chart_tracks: ${ranked.error.message}`);
  const ids = ((ranked.data ?? []) as { track_id: string }[]).map((r) => r.track_id);
  const { data: rows, error } = ids.length ? await sb.from("tracks").select(TRACK_JOIN_COLUMNS).in("id", ids) : { data: [], error: null };
  if (error) throw new Error(`tracks: ${error.message}`);
  const byId = new Map(((rows ?? []) as unknown as TrackJoin[]).map((t) => [t.id, t]));
  const tracks = await resolveTracks(sb, ids.flatMap((id) => byId.get(id) ?? []));
  return { chart, tracks, totalSeconds: tracks.reduce((sum, t) => sum + t.duration, 0) };
}
