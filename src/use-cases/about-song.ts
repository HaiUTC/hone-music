/** Thẻ "About this song": biến dòng `track_ai_tags` (do AI / admin gắn) thành thứ hiển thị. Thuần logic; thiếu dữ liệu thì KHÔNG hiện thẻ. */

export type AboutRow = { summary?: unknown; moods?: unknown; genres?: unknown; language?: unknown; themes?: unknown };
export type About = { summary: string | null; moods: string[]; genres: string[]; language: string | null; themes: string[] };

export const ABOUT_LIMITS = { summary: 300, moods: 3, genres: 4, themes: 4, chip: 30 } as const;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Chuỗi tag sạch: chỉ lấy chuỗi, bỏ khoảng trắng thừa / rỗng / quá dài, bỏ trùng (không phân biệt hoa thường), tối đa `max`, viết hoa chữ đầu. */
function chips(v: unknown, max: number): string[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of v) {
    if (typeof x !== "string") continue;
    const t = x.replace(/\s+/g, " ").trim();
    if (!t || t.length > ABOUT_LIMITS.chip || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(cap(t));
    if (out.length >= max) break;
  }
  return out;
}

/** Mã ngôn ngữ ISO 639-1 → tên tiếng Anh ("vi" → "Vietnamese"). "zxx" (không lời) → "Instrumental". Mã lạ / không hợp lệ → null (ẩn, không hiện rác). */
export function languageName(code: unknown): string | null {
  if (typeof code !== "string") return null;
  const c = code.trim().toLowerCase();
  if (c === "zxx") return "Instrumental";
  if (!/^[a-z]{2,3}$/.test(c)) return null;
  try {
    const name = new Intl.DisplayNames(["en"], { type: "language" }).of(c);
    return name && name.toLowerCase() !== c ? name : null; // không biết tên → trả lại chính mã: bỏ
  } catch { return null; }
}

/** null = không có gì đáng hiện (không có tóm tắt, mood, thể loại, ngôn ngữ lẫn chủ đề). */
export function aboutSong(row: AboutRow | null | undefined): About | null {
  if (!row) return null;
  const summary = typeof row.summary === "string" ? row.summary.replace(/\s+/g, " ").trim().slice(0, ABOUT_LIMITS.summary) || null : null;
  const about: About = { summary, moods: chips(row.moods, ABOUT_LIMITS.moods), genres: chips(row.genres, ABOUT_LIMITS.genres), language: languageName(row.language), themes: chips(row.themes, ABOUT_LIMITS.themes) };
  const empty = !about.summary && !about.moods.length && !about.genres.length && !about.language && !about.themes.length;
  return empty ? null : about;
}
