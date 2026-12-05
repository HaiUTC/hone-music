/** Đường cong năng lượng của một hàng đợi + xếp bài theo đường cong đó. Thuần logic. */
import type { Shape } from "./mood-map";

export type ArrangeItem = {
  id: string;
  artistId?: string | null;
  /** Độ liên quan (0..1, vd. similarity), lớn = hợp hơn. */
  relevance: number;
  /** Mức năng lượng 0..1 từ tag; thiếu → coi là 0,5 và bị phạt nhẹ. */
  energy?: number | null;
};

export const ARRANGE = {
  /** Phạt mỗi đơn vị lệch khỏi năng lượng mục tiêu. */
  alpha: 0.8,
  /** Phạt mỗi bài cùng nghệ sĩ nằm trong `artistWindow` vị trí liền trước. */
  beta: 0.3,
  artistWindow: 5,
  /** Bài thiếu `energy`: phạt nhẹ để bài có tag được ưu tiên khi ngang nhau. */
  missingEnergy: 0.05,
  neutralEnergy: 0.5,
} as const;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Năng lượng mục tiêu ∈ [0,1] tại vị trí `pos` (0-based) của hàng đợi dài `length`. */
export function targetEnergy(shape: Shape, pos: number, length: number): number {
  const t = length <= 1 ? 0 : clamp01(pos / (length - 1));
  switch (shape) {
    case "arc": return clamp01(0.35 + 0.55 * Math.sin(Math.PI * t)); // vừa → đỉnh giữa → xuống
    case "workout": return clamp01(t < 0.4 ? 0.5 + 0.45 * (t / 0.4) : 0.95); // tăng → đỉnh → giữ
    case "focus": return 0.3; // thấp, phẳng
    case "wind-down": return clamp01(0.8 - 0.6 * t); // giảm dần
    case "party": return clamp01(0.65 + 0.3 * Math.sin(4 * Math.PI * t)); // nhiều đỉnh
  }
}

/**
 * Chọn tối đa `length` bài từ `pool` và xếp theo đường cong: mỗi vị trí lấy bài tối đa hoá
 * `relevance − α·|energy − mục tiêu| − β·(số bài cùng nghệ sĩ ở vài vị trí liền trước) − (thiếu energy ? phạt nhẹ : 0)`.
 * Pool nhỏ hơn `length` → trả hết pool. Không lặp id; relevance không hữu hạn bị bỏ; hoà điểm → bài đứng trước trong pool.
 */
export function arrange(pool: ArrangeItem[], length: number, shape: Shape): ArrangeItem[] {
  const seen = new Set<string>();
  const left = pool.filter((p) => {
    if (seen.has(p.id) || !Number.isFinite(p.relevance)) return false;
    seen.add(p.id);
    return true;
  });
  const n = Math.max(0, Math.floor(length));
  const out: ArrangeItem[] = [];
  while (out.length < n && left.length) {
    const want = targetEnergy(shape, out.length, n);
    const recent = out.slice(-ARRANGE.artistWindow);
    let best = 0, bestVal = -Infinity;
    for (let i = 0; i < left.length; i++) {
      const c = left[i];
      const has = typeof c.energy === "number" && Number.isFinite(c.energy);
      const e = has ? clamp01(c.energy as number) : ARRANGE.neutralEnergy;
      const repeats = c.artistId ? recent.filter((r) => r.artistId === c.artistId).length : 0;
      const val = c.relevance - ARRANGE.alpha * Math.abs(e - want) - ARRANGE.beta * repeats - (has ? 0 : ARRANGE.missingEnergy);
      if (val > bestVal) { bestVal = val; best = i; }
    }
    out.push(left.splice(best, 1)[0]);
  }
  return out;
}
