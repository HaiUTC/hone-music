/** Lyric → danh sách dòng sạch + đoạn gối nhau để nhúng vector. Thuần logic. */
import { MAX_LYRIC_CHUNKS } from "./ai-constants";
import { parseLyrics } from "./parse-lrc";

const WINDOW = 5; // 4–6 dòng / đoạn
const OVERLAP = 1; // gối 1 dòng để câu hát nằm ở ranh giới đoạn vẫn tìm được
const CHUNK_MAX_CHARS = 600;
const SECTION = /^\(\s*(?:pre-?chorus|chorus|verse|bridge|intro|outro|hook|refrain|solo)\b[^)]*\)$/i; // "(Chorus)" nguyên dòng

/** Dòng lời đã bỏ mốc thời gian / thẻ meta / thẻ section `[Chorus]`, bỏ dòng rỗng và dòng lặp liền kề. */
export function lyricLines(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  const parsed = parseLyrics(raw);
  const all = parsed.synced ? parsed.lines.map((l) => l.text) : parsed.lines;
  const out: string[] = [];
  for (const row of all) {
    const t = row.replace(/\s+/g, " ").trim();
    if (!t || /^\[[^\]]*\]$/.test(t) || SECTION.test(t)) continue;
    if (out[out.length - 1] === t) continue;
    out.push(t);
  }
  return out;
}

/** Cả bài dạng chữ thuần (dòng nối bằng \n). */
export const lyricText = (raw: string | null | undefined) => lyricLines(raw).join("\n");

/** Chia lời thành các đoạn 5 dòng gối 1 dòng, tối đa MAX_LYRIC_CHUNKS đoạn, bỏ đoạn trùng chữ (điệp khúc lặp). */
export function chunkLyrics(raw: string | null | undefined, max = MAX_LYRIC_CHUNKS): string[] {
  const lines = lyricLines(raw);
  if (!lines.length) return [];
  const step = WINDOW - OVERLAP;
  const chunks: string[][] = [];
  for (let i = 0; i < lines.length; i += step) {
    const win = lines.slice(i, i + WINDOW);
    // đoạn cuối quá ngắn (chỉ 1 dòng gối + ≤ 1 dòng mới) → nối vào đoạn trước (tối đa 6 dòng)
    if (win.length < 3 && chunks.length) { chunks[chunks.length - 1].push(...win.slice(OVERLAP)); break; }
    chunks.push(win);
    if (i + WINDOW >= lines.length) break;
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of chunks) {
    const text = c.join("\n").slice(0, CHUNK_MAX_CHARS);
    if (seen.has(text)) continue;
    seen.add(text);
    out.push(text);
    if (out.length >= max) break;
  }
  return out;
}
