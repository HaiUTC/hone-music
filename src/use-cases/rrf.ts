/** Reciprocal Rank Fusion: gộp nhiều danh sách đã xếp hạng thành một. Thuần logic. */
import { RRF_K } from "./ai-constants";

export type RankedList = { name: string; weight: number; ids: string[] };
export type Fused = { id: string; score: number; from: string[] };

/** score(id) = Σ weight / (k + rank), rank bắt đầu từ 1. id lặp trong cùng danh sách chỉ tính lần đầu. Hoà điểm → ai xuất hiện sớm hơn (theo thứ tự danh sách đưa vào) đứng trước. */
export function rrf(lists: RankedList[], k = RRF_K): Fused[] {
  const map = new Map<string, Fused>();
  for (const list of lists) {
    const seen = new Set<string>();
    list.ids.forEach((id) => {
      if (seen.has(id)) return;
      seen.add(id);
      const rank = seen.size;
      const cur = map.get(id) ?? { id, score: 0, from: [] };
      cur.score += list.weight / (k + rank);
      cur.from.push(list.name);
      map.set(id, cur);
    });
  }
  return [...map.values()].map((f, i) => ({ f, i })).sort((a, b) => b.f.score - a.f.score || a.i - b.i).map((x) => x.f);
}

/** Đưa các id "ghim" (khớp tên chính xác / tiền tố từ tầng 1) lên đầu theo đúng thứ tự cho trước, phần còn lại giữ thứ tự RRF. */
export function pinFirst(pinned: string[], fused: Fused[]): Fused[] {
  const byId = new Map(fused.map((f) => [f.id, f]));
  const head = [...new Set(pinned)].map((id) => byId.get(id) ?? { id, score: Infinity, from: ["name"] });
  const pin = new Set(head.map((f) => f.id));
  return [...head, ...fused.filter((f) => !pin.has(f.id))];
}

/** Bỏ hàng có độ giống < min (kết quả vector rác). */
export const aboveMin = <T extends { similarity: number }>(rows: T[], min: number) => rows.filter((r) => r.similarity >= min);
