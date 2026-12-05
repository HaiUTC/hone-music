/**
 * Bỏ dấu + hạ chữ thường + gộp khoảng trắng để tìm không phân biệt hoa thường / dấu ("vu" khớp "Vũ", "dang" khớp "Đặng").
 * PHẢI khớp hàm SQL `public.fold_text` (supabase/migrations/0011_search_base.sql): cùng bảng ca kiểm ở scripts/lib/fold-cases.mjs.
 */
export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase().replace(/\s+/g, " ").trim();

/** Lọc danh sách theo ô tìm: khớp ở đầu từ nào đó thì xếp trước, khớp ở giữa xếp sau; giữ nguyên thứ tự gốc trong từng nhóm. */
export function filterOptions<T extends { label: string }>(options: T[], query: string): T[] {
  const q = fold(query);
  if (!q) return options;
  const rank = (label: string) => {
    const f = fold(label);
    if (f.startsWith(q)) return 0;
    if (f.split(/\s+/).some((w) => w.startsWith(q))) return 1;
    return f.includes(q) ? 2 : -1;
  };
  return options.map((o, i) => ({ o, r: rank(o.label), i })).filter((x) => x.r >= 0).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.o);
}
