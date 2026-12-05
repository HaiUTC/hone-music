/** Gu người nghe: mỗi tín hiệu (like, nghe hết, bỏ qua, follow nghệ sĩ) → một trọng số cho từng bài. Thuần logic (không đụng mạng / DB). */

/** Mọi hằng số của "gu" nằm ở đây để chỉnh một chỗ. */
export const TASTE = {
  like: 1.0,
  /** Like cũ giảm dần: sau chừng này ngày còn một nửa. */
  likeHalfLifeDays: 60,
  completed: 0.6,
  /** Nghe ≥ 60s nhưng chưa hết bài (server đánh dấu `counted`). */
  counted: 0.4,
  /** Bỏ qua: nghe 2–59s mà không hết bài. */
  skip: -0.5,
  skipMinMs: 2_000,
  skipMaxMs: 59_999,
  /** Bài của nghệ sĩ đang follow: cộng thêm. */
  follow: 0.3,
  /** Chỉ xét lượt nghe trong chừng này ngày gần nhất (khớp với truy vấn `loadTaste`). */
  windowDays: 90,
} as const;

const DAY_MS = 86_400_000;

export type TasteLike = { trackId: string; createdAt: string };
export type TastePlay = { trackId: string; playedMs: number; completed: boolean; counted: boolean; createdAt: string };
export type TasteSignals = {
  likes: TasteLike[];
  plays: TastePlay[];
  /** Bài thuộc các nghệ sĩ user đang follow (tầng truy vấn tự tra ra). */
  followedTrackIds: string[];
};

/** Trọng số của MỘT lượt nghe: hết bài > đủ 60s > bỏ qua (âm) > quá ngắn (0, có thể bấm nhầm). */
export function playWeight(p: Pick<TastePlay, "playedMs" | "completed" | "counted">): number {
  if (p.completed) return TASTE.completed;
  if (p.counted) return TASTE.counted;
  if (p.playedMs >= TASTE.skipMinMs && p.playedMs <= TASTE.skipMaxMs) return TASTE.skip;
  return 0;
}

/** Like giảm theo tuổi (bán rã). Ngày không hợp lệ hoặc nằm ở tương lai → tính như vừa like (không thưởng thêm). */
export function likeWeight(createdAt: string, now: Date): number {
  const t = Date.parse(createdAt);
  const ageDays = Number.isFinite(t) ? Math.max(0, (now.getTime() - t) / DAY_MS) : 0;
  return TASTE.like * 0.5 ** (ageDays / TASTE.likeHalfLifeDays);
}

/**
 * Cộng mọi tín hiệu theo bài → Map<trackId, trọng số>. Dương = thích, âm = hay bỏ qua; bài tổng bằng 0 không có mặt.
 * Lượt nghe ngoài cửa sổ 90 ngày bị bỏ; lượt nghe có ngày hỏng cũng bị bỏ (không đoán).
 */
export function tasteWeights(s: TasteSignals, now: Date): Map<string, number> {
  const out = new Map<string, number>();
  const add = (id: string, w: number) => out.set(id, (out.get(id) ?? 0) + w);
  for (const l of s.likes) add(l.trackId, likeWeight(l.createdAt, now));
  const since = now.getTime() - TASTE.windowDays * DAY_MS;
  for (const p of s.plays) {
    const t = Date.parse(p.createdAt);
    if (!Number.isFinite(t) || t < since) continue;
    const w = playWeight(p);
    if (w) add(p.trackId, w);
  }
  for (const id of new Set(s.followedTrackIds)) add(id, TASTE.follow);
  for (const [id, w] of out) if (Math.abs(w) < 1e-9) out.delete(id);
  return out;
}
