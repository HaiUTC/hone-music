/** Release Radar: bài mới của nghệ sĩ đang follow (14 ngày); không có thì "New on Rhythm" (bài mới nhất toàn app). Thuần logic, không AI. */

export const RADAR = { days: 14, limit: 30, /** số bài mới nhất đọc từ DB để chọn */ scan: 120 } as const;

export type RadarRow = { id: string; artistId: string | null; createdAt: string };
export type RadarPick = { source: "followed" | "new"; ids: string[] };

const DAY_MS = 86_400_000;

/**
 * Chọn id bài theo thứ tự mới nhất trước, tối đa `limit`.
 * - followed: bài của nghệ sĩ trong `followed` tạo trong `days` ngày gần nhất.
 * - Không có bài nào như vậy (chưa follow ai / họ không ra bài mới) → new: bài mới nhất của mọi nghệ sĩ.
 * Bài không có nghệ sĩ (Suno của người dùng) và ngày hỏng bị bỏ. Id trùng chỉ tính một lần.
 */
export function pickRadar(rows: RadarRow[], followed: string[], now: Date, opts: { days?: number; limit?: number } = {}): RadarPick {
  const days = opts.days ?? RADAR.days, limit = Math.max(0, Math.floor(opts.limit ?? RADAR.limit));
  const seen = new Set<string>();
  const dated = rows
    .map((r) => ({ r, t: Date.parse(r.createdAt) }))
    .filter(({ r, t }) => r.artistId && Number.isFinite(t) && !seen.has(r.id) && (seen.add(r.id), true))
    .sort((a, b) => b.t - a.t); // sort ổn định: cùng giờ giữ thứ tự đầu vào
  const follow = new Set(followed);
  const since = now.getTime() - days * DAY_MS;
  const mine = dated.filter(({ r, t }) => follow.has(r.artistId!) && t >= since);
  return mine.length
    ? { source: "followed", ids: mine.slice(0, limit).map((x) => x.r.id) }
    : { source: "new", ids: dated.slice(0, limit).map((x) => x.r.id) };
}

/** "A" · "A and B" · "A, B and more" (bỏ tên rỗng / trùng); không có tên → "". */
export function describeArtists(names: string[]): string {
  const uniq = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  if (uniq.length <= 1) return uniq[0] ?? "";
  return uniq.length === 2 ? `${uniq[0]} and ${uniq[1]}` : `${uniq[0]}, ${uniq[1]} and more`;
}
