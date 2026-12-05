/** Sửa hàng đợi phát (thêm cuối / chèn kế tiếp / kéo đổi chỗ / lọc trùng). Thuần logic: không đụng store, không đổi mảng đầu vào. */

/** Hàng đợi tối đa chừng này bài (giữ bộ nhớ + bản lưu IndexedDB gọn; autoplay không thể làm nó phình mãi). */
export const QUEUE_MAX = 500;

const room = (queue: readonly unknown[]) => Math.max(0, QUEUE_MAX - queue.length);

/** Thêm vào CUỐI hàng đợi. Quá `QUEUE_MAX` thì cắt phần thêm vào (không bao giờ cắt bài đang có). */
export const appended = <T>(queue: readonly T[], tracks: readonly T[]): T[] => [...queue, ...tracks.slice(0, room(queue))];

/** Chèn NGAY SAU bài đang phát (`index`), đúng thứ tự `tracks`. Quá `QUEUE_MAX` thì cắt phần chèn. */
export function insertedNext<T>(queue: readonly T[], index: number, tracks: readonly T[]): T[] {
  const at = Math.min(Math.max(index + 1, 0), queue.length);
  return [...queue.slice(0, at), ...tracks.slice(0, room(queue)), ...queue.slice(at)];
}

/**
 * Kéo bài sắp phát ở vị trí `from` tới vị trí `to` (cả hai phải NẰM SAU bài đang phát và trong hàng đợi, khác nhau).
 * Trả hàng đợi mới, hoặc null nếu không hợp lệ / không đổi gì. Bài đang phát và các bài đã qua không bao giờ bị động tới,
 * nên `index` của bài đang phát KHÔNG đổi.
 */
export function moved<T>(queue: readonly T[], index: number, from: number, to: number): T[] | null {
  const n = queue.length;
  if (![index, from, to].every(Number.isInteger)) return null;
  if (from <= index || to <= index || from >= n || to >= n || from === to) return null;
  const out = [...queue];
  const [item] = out.splice(from, 1);
  out.splice(to, 0, item);
  return out;
}

/** Chỉ những bài CHƯA có trong hàng đợi (so theo id) và không trùng nhau: dùng cho autoplay / mood, không lặp lại bài đã xếp. */
export function onlyNew<T extends { id: string }>(queue: readonly { id: string }[], tracks: readonly T[]): T[] {
  const seen = new Set(queue.map((t) => t.id));
  return tracks.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
}

/** Thay MỌI bài sắp phát bằng `tracks` (giữ nguyên các bài đã qua và bài đang phát). Bỏ bài trùng nhau và chính bài đang phát; cắt theo `QUEUE_MAX`. */
export function replacedNext<T extends { id: string }>(queue: readonly T[], index: number, tracks: readonly T[]): T[] {
  const keep = queue.slice(0, Math.min(Math.max(index + 1, 0), queue.length));
  const current = keep[index]?.id;
  const seen = new Set<string>(current ? [current] : []);
  const fresh = tracks.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
  return [...keep, ...fresh.slice(0, room(keep))];
}

/** Đánh dấu bài do hàng đợi thông minh thêm vào (trả bản sao, không sửa đối tượng gốc). */
export const asSmart = <T extends object>(tracks: readonly T[]): (T & { smart: true })[] => tracks.map((t) => ({ ...t, smart: true as const }));

/** Nguồn phát để thống kê: bài do hàng đợi thông minh thêm vào luôn là `queue`; còn lại theo nguồn của cả hàng đợi (có thể null). */
export const sourceOf = <S>(track: { smart?: boolean } | null | undefined, source: S | null): S | { type: "queue" } | null => (track?.smart ? { type: "queue" } : source);
