/**
 * Khoá bài Premium ở phía client (UI + hàng đợi). Chỉ để UX: server (/api/stream + Worker) mới là chỗ chặn thật.
 * isPremium: null / undefined = chưa biết → KHÔNG khoá (tránh nháy khoá khi chưa seed entitlement).
 */
export type Lockable = { access?: string | null };

export const isLocked = (track: Lockable | null | undefined, isPremium: boolean | null | undefined): boolean =>
  track?.access === "premium" && isPremium === false;

/**
 * Chỉ số bài phát được đầu tiên bắt đầu từ `start` (tính cả `start`) theo chiều `dir`; -1 nếu không có.
 * wrap = true: hết hàng đợi thì quay vòng (đi tối đa một vòng).
 */
export function playableIndexFrom(queue: readonly Lockable[], start: number, dir: 1 | -1, isPremium: boolean | null | undefined, wrap = false): number {
  const n = queue.length;
  if (!n || !Number.isInteger(start)) return -1;
  for (let step = 0; step < n; step++) {
    let i = start + dir * step;
    if (wrap) i = ((i % n) + n) % n;
    else if (i < 0 || i >= n) return -1;
    if (!isLocked(queue[i], isPremium)) return i;
  }
  return -1;
}

/** Bài phát được kế tiếp / trước `from` (không tính `from`); -1 khi không còn bài nào → caller mở dialog Upgrade. */
export const nextPlayableIndex = (queue: readonly Lockable[], from: number, dir: 1 | -1, isPremium: boolean | null | undefined, wrap = false): number => {
  const n = queue.length;
  if (!n || !Number.isInteger(from)) return -1;
  const i = playableIndexFrom(queue, from + dir, dir, isPremium, wrap);
  return i === from ? -1 : i; // quay vòng mà chỉ còn chính bài hiện tại → không có bài khác
};

/** Hàng đợi có ít nhất một bài nghe được không (false → mở dialog Upgrade). */
export const hasPlayable = (queue: readonly Lockable[], isPremium: boolean | null | undefined): boolean => queue.some((t) => !isLocked(t, isPremium));
