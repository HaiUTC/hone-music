import { presetRange } from "../stats-range";

export type WrappedKind = "year" | "30d";

/** `?wrapped=` trong hồ sơ: `30d` hoặc `year`; thiếu / lạ → year. */
export const parseWrappedKind = (v: unknown): WrappedKind => ((Array.isArray(v) ? v[0] : v) === "30d" ? "30d" : "year");

/** This year = [1/1 UTC, đầu ngày UTC mai); Last 30 days = 30 ngày gần nhất tính cả hôm nay. Ranh giới UTC (khớp RPC); luôn ≤ 400 ngày. */
export function wrappedRange(kind: WrappedKind, now: Date = new Date()): { from: string; to: string } {
  if (kind === "30d") return presetRange(30, now);
  const to = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + 86_400_000;
  return { from: new Date(Date.UTC(now.getUTCFullYear(), 0, 1)).toISOString(), to: new Date(to).toISOString() };
}

export const WRAPPED_LABELS: Record<WrappedKind, string> = { year: "This year", "30d": "Last 30 days" };
