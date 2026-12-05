/** Autoplay (hàng đợi thông minh) phía trình duyệt: khi nào nên xin thêm bài, và xin bằng tham số nào. Thuần logic. */
import { QUEUE_LIMITS } from "./recommend/queue-input";

export type AutoplayCtx = {
  /** công tắc Autoplay của người dùng */
  enabled: boolean;
  /** quyền Premium (null = chưa biết → CHƯA xin, tránh gọi API sẽ bị 403) */
  premium: boolean | null;
  playing: boolean;
  repeat: "off" | "all" | "one";
  shuffle: boolean;
  queueLen: number;
  index: number;
  /** khoá của lần xin gần nhất (xem `fetchKey`); cùng khoá = không xin lại */
  lastKey: string | null;
  inFlight: boolean;
};

/** Một "tình huống" xin bài: đúng bài đang phát + đúng độ dài hàng đợi. Hết hàng đợi mà không thêm được gì → khoá không đổi → không xin lặp. */
export const fetchKey = (currentId: string, queueLen: number) => `${currentId}:${queueLen}`;

/** Số bài sắp phát còn lại (sau bài đang phát) mà vẫn xin thêm: "còn ≤ 1 bài". */
export const AUTOPLAY_REMAINING = 1;

/**
 * Xin thêm bài khi: bật + Premium + ĐANG phát + repeat off (repeat all/one tự lặp, không cần) + không shuffle (shuffle bốc ngẫu nhiên trong hàng đợi, không "hết")
 * + còn ≤ 1 bài sắp phát + chưa xin cho tình huống này + không có lần xin nào đang chạy.
 * Đang tạm dừng thì không xin (mở lại trang với hàng đợi cũ không gọi API).
 */
export function shouldFetchAutoplay(c: AutoplayCtx, currentId: string | undefined): boolean {
  if (!c.enabled || c.premium !== true || !c.playing || c.repeat !== "off" || c.shuffle || c.inFlight) return false;
  if (!currentId || c.queueLen === 0 || c.index < 0 || c.index >= c.queueLen) return false;
  if (c.queueLen - c.index - 1 > AUTOPLAY_REMAINING) return false;
  return c.lastKey !== fetchKey(currentId, c.queueLen);
}

const uniq = (ids: string[]) => [...new Set(ids)];

/**
 * Tham số cho `GET /api/queue/similar`: bài hiện tại + tối đa 4 bài vừa nghe trước đó (gần nhất trước, làm "mạch nghe") +
 * tối đa 50 id đang nằm trong hàng đợi (gần bài hiện tại nhất trước) để server không gợi ý lại bài đã xếp. Không có bài hiện tại → null.
 */
export function similarParams(queue: readonly { id: string }[], index: number, limit = QUEUE_LIMITS.similarDefault): URLSearchParams | null {
  const cur = queue[index];
  if (!cur) return null;
  const before = queue.slice(0, index).map((t) => t.id).reverse().filter((id) => id !== cur.id);
  const seed = uniq(before).slice(0, QUEUE_LIMITS.seedMax);
  const near = queue.map((t, i) => ({ id: t.id, d: Math.abs(i - index) })).sort((a, b) => a.d - b.d).map((x) => x.id);
  const exclude = uniq(near).filter((id) => id !== cur.id).slice(0, QUEUE_LIMITS.excludeMax);
  const p = new URLSearchParams({ track: cur.id, limit: String(limit) });
  if (seed.length) p.set("seed", seed.join(","));
  if (exclude.length) p.set("exclude", exclude.join(","));
  return p;
}
