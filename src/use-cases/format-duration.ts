/** Tổng thời lượng kiểu Spotify: ≥ 1 giờ → "2 hr 7 min"; < 1 giờ → "45 min 12 sec"; < 1 phút → "30 sec"; 0 → "". Thuần logic. */
export function formatTotal(seconds: number): string {
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  if (s === 0) return "";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} hr ${m} min`;
  if (m > 0) return `${m} min ${s % 60} sec`;
  return `${s} sec`;
}

/** "1 save" / "1,362 saves"; chưa ai lưu → null (không hiện). */
export function formatSaves(n: number): string | null {
  if (!Number.isFinite(n) || n < 1) return null;
  return `${n.toLocaleString("en-US")} ${n === 1 ? "save" : "saves"}`;
}

/** "31 songs, 2 hr 7 min" (không có bài → "0 songs"). */
export function formatSongs(count: number, seconds: number): string {
  const label = `${count} ${count === 1 ? "song" : "songs"}`;
  const total = formatTotal(seconds);
  return total ? `${label}, ${total}` : label;
}
