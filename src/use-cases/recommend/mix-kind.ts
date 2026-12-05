/** Các loại "playlist ảo" của Made for you + hằng số của Daily Mix. Thuần logic. */

export const MIX = {
  maxDaily: 4,
  /** Mix ít hơn chừng này bài thì không hiện. */
  minTracks: 5,
  limit: 30,
  /** Một cụm mood cần ít nhất chừng này bài ĐÃ THÍCH mới thành một mix (catalog nhỏ nên thấp). */
  clusterMin: 2,
  /** Bài đã thích dùng để tính vector tâm của một cụm (mới thích nhất trước). */
  likesPerCluster: 12,
  /** Phần "quen" (bài đã thích / đã nghe / nghệ sĩ quen) của một mix; phần còn lại là bài mới. */
  familiarShare: 0.6,
  /** Điểm liên quan được xê dịch ngẫu nhiên có hạt giống (±jitter/2) để mix đổi dần mỗi ngày. */
  jitter: 0.06,
  candidates: 60,
  /** Bài đã nghe trong chừng này ngày thì không còn là "mới". */
  freshDays: 30,
} as const;

export type MixKind = { type: "daily"; index: number } | { type: "discover" } | { type: "radar" };

export const dailyKind = (index: number) => `daily-mix-${index + 1}`;
export const DISCOVER_KIND = "discover";
export const RADAR_KIND = "release-radar";

/** Đoạn URL → loại mix; sai / ngoài phạm vi (daily-mix-0, daily-mix-5, daily-mix-01…) → null. */
export function parseMixKind(raw: unknown): MixKind | null {
  if (raw === DISCOVER_KIND) return { type: "discover" };
  if (raw === RADAR_KIND) return { type: "radar" };
  const m = typeof raw === "string" ? /^daily-mix-([1-9])$/.exec(raw) : null;
  return m && Number(m[1]) <= MIX.maxDaily ? { type: "daily", index: Number(m[1]) - 1 } : null;
}

/** Release Radar miễn phí; Daily Mix + Discover chỉ Premium. */
export const needsPremium = (k: MixKind) => k.type !== "radar";
