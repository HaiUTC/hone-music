/** Dựng văn bản đưa vào embedding / LLM + chuẩn hoá câu truy vấn + content_hash. Thuần logic (chỉ dùng node:crypto cho hash). */
import { createHash } from "node:crypto";
import { EMBED_TEXT_MAX_CHARS, PROFILE_LYRICS_MAX_CHARS, QUERY_MAX_CHARS, TAG_LYRICS_MAX_CHARS, TAG_PROMPT_VERSION } from "./ai-constants";
import { lyricText } from "./lyric-chunks";

/** Cắt theo ký tự Unicode (không cắt đôi cặp surrogate). */
export const cutChars = (s: string, max: number) => { const a = Array.from(s); return a.length <= max ? s : a.slice(0, max).join(""); };

/** Câu truy vấn gửi đi embed: gộp khoảng trắng, cắt ≤ 200 ký tự. Rỗng → "". */
export const normalizeQuery = (q: string) => cutChars(q.replace(/\s+/g, " ").trim(), QUERY_MAX_CHARS).trim();

/** Khoá cache: giữ dấu (embedding khác nhau theo dấu), bỏ khác biệt hoa thường / khoảng trắng. */
export const queryCacheKey = (model: string, q: string) => `${model}\n${normalizeQuery(q).toLowerCase()}`;

export type ProfileInput = { title: string; artist: string; summary?: string | null; moods?: string[]; themes?: string[]; lyrics?: string | null };

/** "Hồ sơ bài" để nhúng (trả lời kiểu "bài buồn nói về mưa"): tên — nghệ sĩ, tóm tắt, mood, chủ đề, đầu lời bài. */
export function buildProfileText(p: ProfileInput): string {
  const parts = [`${p.title} — ${p.artist}`.trim()];
  if (p.summary?.trim()) parts.push(p.summary.trim());
  if (p.moods?.length) parts.push(`Moods: ${p.moods.join(", ")}`);
  if (p.themes?.length) parts.push(`Themes: ${p.themes.join(", ")}`);
  const lyric = cutChars(lyricText(p.lyrics), PROFILE_LYRICS_MAX_CHARS);
  if (lyric) parts.push(lyric);
  return cutChars(parts.join("\n"), EMBED_TEXT_MAX_CHARS);
}

/** Lời bài (đã bỏ mốc thời gian) gửi cho LLM gắn tag, cắt ≤ 3000 ký tự. */
export const lyricsForTagging = (raw: string | null | undefined) => cutChars(lyricText(raw), TAG_LYRICS_MAX_CHARS);

/** Dấu vân tay nội dung bài: đổi tên / nghệ sĩ / lyric / phiên bản prompt → lập chỉ mục lại; giống → bỏ qua. */
export const contentHash = (title: string, artist: string, lyrics: string | null | undefined) =>
  createHash("sha256").update(JSON.stringify([TAG_PROMPT_VERSION, title, artist, lyrics ?? ""])).digest("hex");
