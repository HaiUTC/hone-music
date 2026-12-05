/** Chia trục cho biểu đồ SVG tự viết. Thuần số học. */

/** Số "đẹp" ≥ max (1, 2, 5 × 10^k). max ≤ 0 / không hợp lệ → 1 (biểu đồ toàn 0 vẫn có trục). */
export function niceMax(max: number): number {
  if (!Number.isFinite(max) || max <= 0) return 1;
  const exp = Math.floor(Math.log10(max)), base = 10 ** exp, f = max / base;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * base;
}

/** Các vạch trục Y từ 0 tới `niceMax(max)`, `count` khoảng (mặc định 4) — nguyên nếu số đủ lớn; bỏ vạch trùng khi max rất nhỏ (max=1 → 0, 1). */
export function yTicks(max: number, count = 4): number[] {
  const top = niceMax(max);
  const step = top / Math.max(1, Math.floor(count));
  const ticks = Array.from({ length: Math.max(1, Math.floor(count)) + 1 }, (_, i) => Math.round(i * step * 1000) / 1000);
  return ticks.filter((t, i) => i === 0 || (t !== ticks[i - 1] && Number.isInteger(t)));
}

/** Giá trị → toạ độ SVG trong khung `w × h` (y đảo: 0 ở đáy). Một điểm → đặt giữa; rỗng → []. `top` là đỉnh trục (mặc định niceMax của giá trị lớn nhất). */
export function scalePoints(values: readonly number[], w: number, h: number, top?: number): { x: number; y: number }[] {
  if (!values.length) return [];
  const t = top ?? niceMax(Math.max(...values));
  return values.map((v, i) => ({
    x: values.length === 1 ? w / 2 : (i / (values.length - 1)) * w,
    y: h - (Math.max(0, Number.isFinite(v) ? v : 0) / t) * h,
  }));
}

/** Chuỗi `points` cho <polyline>. */
export const polyline = (pts: readonly { x: number; y: number }[]) => pts.map((p) => `${Math.round(p.x * 100) / 100},${Math.round(p.y * 100) / 100}`).join(" ");
