/** Trộn gu của hai người cho Blend: danh sách bài xen kẽ + phần trăm hợp gu. Thuần logic. */
import { cosine } from "./mix-vector";

/**
 * Bài CẢ HAI cùng có (theo thứ tự của A) lên đầu, sau đó xen kẽ A, B, A, B… bỏ trùng. Một bên hết thì lấy tiếp bên còn lại.
 * Tối đa `limit` bài, không lặp id.
 */
export function blendMerge(a: string[], b: string[], limit: number): string[] {
  const inB = new Set(b);
  const shared = [...new Set(a.filter((id) => inB.has(id)))];
  const out = [...shared];
  const used = new Set(out);
  const restA = a.filter((id) => !used.has(id)), restB = b.filter((id) => !used.has(id));
  for (let i = 0; i < Math.max(restA.length, restB.length); i++) {
    for (const id of [restA[i], restB[i]]) if (id !== undefined && !used.has(id)) { used.add(id); out.push(id); }
  }
  return out.slice(0, Math.max(0, Math.floor(limit)));
}

/** % hợp gu = cosine giữa hai vector gu, kẹp 0..1 rồi làm tròn 0..100. Thiếu vector của một bên → null (không bịa số). */
export function matchPercent(a: number[] | null | undefined, b: number[] | null | undefined): number | null {
  if (!a || !b || a.length !== b.length) return null;
  return Math.round(Math.min(1, Math.max(0, cosine(a, b))) * 100);
}
