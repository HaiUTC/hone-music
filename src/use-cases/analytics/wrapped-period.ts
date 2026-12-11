import { presetRange, STATS_OFFSET_MS, startOfStatsDay } from "../stats-range";

export type WrappedKind = "year" | "30d";

/** `?wrapped=` trong hồ sơ: `30d` hoặc `year`; thiếu / lạ → year. */
export const parseWrappedKind = (v: unknown): WrappedKind => ((Array.isArray(v) ? v[0] : v) === "30d" ? "30d" : "year");

/** This year = [1/1 giờ VN, đầu ngày VN mai); Last 30 days = 30 ngày gần nhất tính cả hôm nay. Ranh giới theo giờ VN (khớp RPC); luôn ≤ 400 ngày. */
export function wrappedRange(kind: WrappedKind, now: Date = new Date()): { from: string; to: string } {
  if (kind === "30d") return presetRange(30, now);
  const to = startOfStatsDay(now) + 86_400_000;
  const year = new Date(now.getTime() + STATS_OFFSET_MS).getUTCFullYear(); // năm hiện tại THEO GIỜ VN (đêm giao thừa UTC vẫn là năm mới ở VN)
  return { from: new Date(Date.UTC(year, 0, 1) - STATS_OFFSET_MS).toISOString(), to: new Date(to).toISOString() };
}

export const WRAPPED_LABELS: Record<WrappedKind, string> = { year: "This year", "30d": "Last 30 days" };
