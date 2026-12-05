/** Phép toán vector cho gu / hàng đợi: cosine, chuẩn hoá, trung bình có trọng số. Thuần logic. */

export type Weighted = { vec: number[]; w: number };

const norm = (v: number[]) => Math.sqrt(v.reduce((s, x) => s + x * x, 0));
const valid = (v: unknown): v is number[] => Array.isArray(v) && v.length > 0 && v.every((x) => Number.isFinite(x));

/** Chuẩn hoá về độ dài 1. Vector toàn 0 (hoặc hỏng) → null. */
export function normalize(v: number[]): number[] | null {
  if (!valid(v)) return null;
  const n = norm(v);
  return n < 1e-9 ? null : v.map((x) => x / n);
}

/** Độ giống cosine ∈ [-1, 1]. Khác chiều / toàn 0 / hỏng → 0 (coi như không liên quan, không ném lỗi). */
export function cosine(a: number[], b: number[]): number {
  if (!valid(a) || !valid(b) || a.length !== b.length) return 0;
  const na = norm(a), nb = norm(b);
  if (na < 1e-9 || nb < 1e-9) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot / (na * nb);
}

/** Phần trừ (từ các bài hay bị bỏ qua) tối đa bằng chừng này độ dài của phần cộng → không bao giờ đảo hướng gu. */
export const NEGATIVE_CAP = 0.5;

/**
 * Vector trung bình có trọng số, đã chuẩn hoá L2.
 * - Trọng số dương cộng vào; âm trừ ra nhưng bị kẹp (≤ NEGATIVE_CAP × độ dài phần cộng) để không đảo hướng.
 * - Bỏ qua mục có trọng số 0 / không hữu hạn, vector hỏng, vector toàn 0, vector khác chiều với vector hợp lệ đầu tiên.
 * - Không có tín hiệu dương nào (hoặc kết quả triệt tiêu) → null: tầng trên rơi về "cold start".
 */
export function mixVectors(items: Weighted[]): number[] | null {
  const usable = items.filter((i) => valid(i.vec) && Number.isFinite(i.w) && i.w !== 0 && norm(i.vec) >= 1e-9);
  if (!usable.length) return null;
  const dim = usable[0].vec.length;
  const same = usable.filter((i) => i.vec.length === dim);
  const sum = (sel: (w: number) => number) => {
    const acc = new Array<number>(dim).fill(0);
    for (const { vec, w } of same) { const k = sel(w); if (k) for (let i = 0; i < dim; i++) acc[i] += k * vec[i]; }
    return acc;
  };
  const pos = sum((w) => (w > 0 ? w : 0));
  const neg = sum((w) => (w < 0 ? -w : 0));
  const np = norm(pos), nn = norm(neg);
  if (np < 1e-9) return null;
  const k = nn > 1e-9 ? Math.min(1, (NEGATIVE_CAP * np) / nn) : 0;
  return normalize(pos.map((x, i) => x - k * neg[i]));
}
