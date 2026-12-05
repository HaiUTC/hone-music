/** Thứ tự cuối của kết quả tìm: `rank` từ search_catalog (0 trùng · 1 bắt đầu bằng · 2 chứa · 3 gần đúng · 4 khớp lyric), rồi loại (nghệ sĩ → bài → playlist), rồi độ giống. Thuần logic. */

export type Kind = "artist" | "song" | "playlist";
export const KIND_ORDER: Record<Kind, number> = { artist: 0, song: 1, playlist: 2 };
export type Ranked = { kind: Kind; rank: number; score: number };

/** Ổn định: hai phần tử hoà nhau giữ nguyên thứ tự gốc (như bản `ilike` cũ). Không sửa mảng đầu vào. */
export function sortRanked<T extends Ranked>(rows: T[]): T[] {
  return rows.map((r, i) => ({ r, i })).sort((a, b) =>
    a.r.rank - b.r.rank || KIND_ORDER[a.r.kind] - KIND_ORDER[b.r.kind] || b.r.score - a.r.score || a.i - b.i).map((x) => x.r);
}

/** Rank nhỏ nhất (tốt nhất); không có kết quả → Infinity. */
export const bestRank = (rows: { rank: number }[]) => rows.reduce((m, r) => Math.min(m, r.rank), Infinity);

/** "Did you mean" chỉ hợp lý khi không có gì khớp tên chính xác / tiền tố / chứa: 0 kết quả hoặc toàn rank ≥ 3. */
export const wantsCorrection = (rows: { rank: number }[]) => rows.length === 0 || bestRank(rows) >= 3;
