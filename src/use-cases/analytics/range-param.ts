import { PRESET_DAYS, presetRange } from "../stats-range";

/** `?range=` của trang Analytics: chỉ nhận 7 / 30 / 90 (chuỗi hoặc mảng chuỗi của Next); giá trị lạ / thiếu → 30. */
export function parseRangeDays(v: unknown): (typeof PRESET_DAYS)[number] {
  const raw = Array.isArray(v) ? v[0] : v;
  const n = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : NaN;
  return (PRESET_DAYS as readonly number[]).includes(n) ? (n as (typeof PRESET_DAYS)[number]) : 30;
}

/** Kỳ hiện tại và kỳ liền trước cùng độ dài (để so ▲/▼). Cùng ranh giới UTC với RPC. */
export function comparisonRanges(days: number, now: Date = new Date()): { cur: { from: string; to: string }; prev: { from: string; to: string } } {
  const cur = presetRange(days, now);
  const span = new Date(cur.to).getTime() - new Date(cur.from).getTime();
  return { cur, prev: { from: new Date(new Date(cur.from).getTime() - span).toISOString(), to: cur.from } };
}
