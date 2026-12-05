/** Vector ↔ văn bản. PostgREST trả cột `vector` dưới dạng chuỗi "[0.1,0.2,…]"; RPC nhận tham số vector cũng ở dạng chuỗi đó. Thuần logic. */

/** Chuỗi "[…]" (hoặc mảng số) → mảng số. Rỗng / có phần tử không phải số hữu hạn / không đúng dạng → null. */
export function parseVector(v: unknown): number[] | null {
  if (Array.isArray(v)) return v.length > 0 && v.every((x) => typeof x === "number" && Number.isFinite(x)) ? (v as number[]) : null;
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (t.length < 3 || t[0] !== "[" || t[t.length - 1] !== "]") return null;
  const out = t.slice(1, -1).split(",").map((s) => (s.trim() === "" ? NaN : Number(s)));
  return out.every((x) => Number.isFinite(x)) ? out : null;
}

/** Mảng số → chuỗi "[…]" để truyền cho RPC. */
export const toVectorLiteral = (v: number[]): string => `[${v.join(",")}]`;
