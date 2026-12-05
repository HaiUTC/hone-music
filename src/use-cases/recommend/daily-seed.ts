/** Xáo trộn ổn định theo (user, ngày): Daily Mix không đổi trong ngày, sang ngày mới thì khác. Thuần logic. */

/** Ranh giới "ngày" tính theo giờ Việt Nam (UTC+7) vì người dùng chính ở VN: mix đổi lúc 00:00 giờ VN. */
export const DAY_TZ_OFFSET_MIN = 7 * 60;

/** `YYYY-MM-DD` của thời điểm `now` ở múi giờ lệch `offsetMin` phút so với UTC. */
export function dayKey(now: Date, offsetMin = DAY_TZ_OFFSET_MIN): string {
  return new Date(now.getTime() + offsetMin * 60_000).toISOString().slice(0, 10);
}

/** FNV-1a 32 bit: chuỗi → số nguyên không dấu (rẻ, ổn định giữa các lần chạy / máy). */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/** Hạt giống theo (user, ngày, nhãn mix). `salt` để mỗi mix một thứ tự riêng. */
export const seedFor = (userId: string, day: string, salt = "") => hashSeed(`${userId}|${day}|${salt}`);

/** PRNG mulberry32: cùng hạt giống → cùng dãy số ∈ [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates với hạt giống; trả mảng MỚI, không sửa đầu vào. */
export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  const rnd = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
