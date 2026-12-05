/** So kỳ này với kỳ trước cho ô số. `new` = kỳ trước bằng 0 mà kỳ này có (không chia cho 0, không nói "tăng vô hạn"). */
export type Delta = { dir: "up" | "down" | "flat" | "new"; pct: number | null };

export function delta(current: number, previous: number): Delta {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return { dir: "flat", pct: null };
  if (previous === 0) return current > 0 ? { dir: "new", pct: null } : { dir: "flat", pct: null };
  const pct = Math.round(((current - previous) / previous) * 100);
  return { dir: pct > 0 ? "up" : pct < 0 ? "down" : "flat", pct: Math.abs(pct) };
}

/** "▲ 12%" · "▼ 5%" · "New" · "—" (không đổi / không có dữ liệu). */
export const formatDelta = (d: Delta) => (d.dir === "up" ? `▲ ${d.pct}%` : d.dir === "down" ? `▼ ${d.pct}%` : d.dir === "new" ? "New" : "—");

/** Tỉ lệ nghe hết bài (%), làm tròn; chưa có lượt nào → null. `completions` có thể > `sessions` do lượt chưa đủ ngưỡng vẫn có thể hết bài → kẹp ở 100. */
export const completionRate = (completions: number, sessions: number) => (sessions > 0 ? Math.min(100, Math.round((completions / sessions) * 100)) : null);
