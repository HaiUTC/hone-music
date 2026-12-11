/**
 * Khoảng thời gian cho thống kê (plan 7 dùng chung). Ngày thống kê tính theo GIỜ VIỆT NAM (UTC+7, không có giờ mùa hè): một "ngày" bắt đầu lúc 00:00 giờ VN,
 * khớp RPC `stats_series` (date_trunc theo 'Asia/Ho_Chi_Minh', migration 0017). Muốn đổi múi giờ: sửa hai hằng số dưới đây + chuỗi múi giờ trong 0017.
 */
export const STATS_TZ = "Asia/Ho_Chi_Minh";
export const STATS_OFFSET_MS = 7 * 3_600_000;
export const PRESET_DAYS = [7, 30, 90] as const;
export type Bucket = "day" | "week";
/** Khớp stats_assert trong 0010_events.sql */
export const MAX_RANGE_DAYS = 400;
export const MAX_LIMIT = 100;

const DAY_MS = 86_400_000;
/** Đầu ngày (00:00 giờ VN) chứa `d`, tính bằng ms epoch. */
export const startOfStatsDay = (d: Date) => Math.floor((d.getTime() + STATS_OFFSET_MS) / DAY_MS) * DAY_MS - STATS_OFFSET_MS;

/** N ngày gần nhất, tính cả hôm nay: [đầu ngày VN (N-1) ngày trước, đầu ngày VN mai). `days` phải là số nguyên 1..400. */
export function presetRange(days: number, now: Date = new Date()): { from: string; to: string } {
  if (!Number.isInteger(days) || days < 1 || days > MAX_RANGE_DAYS) throw new RangeError(`days must be an integer 1..${MAX_RANGE_DAYS}`);
  const to = startOfStatsDay(now) + DAY_MS;
  return { from: new Date(to - days * DAY_MS).toISOString(), to: new Date(to).toISOString() };
}

/** Kiểm tra khoảng tuỳ chọn (ISO / Date): hợp lệ, from < to, không quá 400 ngày. */
export function checkRange(from: string | Date, to: string | Date): { ok: true; from: string; to: string } | { ok: false; error: string } {
  const f = new Date(from).getTime(), t = new Date(to).getTime();
  if (!Number.isFinite(f) || !Number.isFinite(t)) return { ok: false, error: "Invalid date" };
  if (t <= f) return { ok: false, error: "End must be after start" };
  if (t - f > MAX_RANGE_DAYS * DAY_MS) return { ok: false, error: `Range can't exceed ${MAX_RANGE_DAYS} days` };
  return { ok: true, from: new Date(f).toISOString(), to: new Date(t).toISOString() };
}

/** Khoảng ≤ 90 ngày → theo ngày, dài hơn → theo tuần (biểu đồ không quá ~58 cột). */
export const bucketFor = (from: string | Date, to: string | Date): Bucket =>
  (new Date(to).getTime() - new Date(from).getTime()) / DAY_MS <= 90 ? "day" : "week";

/** `p_limit` hợp lệ cho RPC (1..100, mặc định 20). */
export const clampLimit = (n: unknown, fallback = 20) => (typeof n === "number" && Number.isFinite(n) ? Math.min(MAX_LIMIT, Math.max(1, Math.floor(n))) : fallback);

/** Nhãn trục: "Dec 5" (ngày) hoặc "Week of Dec 1" (tuần). Mặc định giờ VN để khớp bucket của DB; truyền `timeZone` để hiển thị theo múi giờ khác. */
export function bucketLabel(iso: string | Date, bucket: Bucket, timeZone = STATS_TZ) {
  const text = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone }).format(new Date(iso));
  return bucket === "week" ? `Week of ${text}` : text;
}
