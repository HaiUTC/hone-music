/** Đọc lyric dạng LRC (`[mm:ss.xx] lời`) hoặc chữ thường. Thuần logic, không phụ thuộc gì. */

export type LrcLine = { time: number; text: string };
export type ParsedLyrics = { synced: true; lines: LrcLine[] } | { synced: false; lines: string[] };

const LINE = /^\s*((?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]\s*)+)(.*)$/;
const STAMP = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const OFFSET = /^\s*\[offset:\s*([+-]?\d+)\s*\]/i;
const WORD_TAG = /<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g; // enhanced LRC (theo từng từ): bỏ thẻ, giữ lời
const META = /^\s*\[[a-z]+:[^\]]*\]\s*$/i; // [ti:..] [ar:..] ...

const seconds = (m: string, s: string, frac?: string) => Number(m) * 60 + Number(s) + (frac ? Number(`0.${frac}`) : 0);

export function parseLyrics(raw: string): ParsedLyrics {
  const rows = raw.split(/\r?\n/);
  const offsetRow = rows.map((r) => OFFSET.exec(r)).find(Boolean);
  const shift = offsetRow ? Number(offsetRow[1]) / 1000 : 0; // offset dương = lời hiện sớm hơn

  const lines: LrcLine[] = [];
  for (const row of rows) {
    const m = LINE.exec(row);
    if (!m) continue;
    const text = m[2].replace(WORD_TAG, "").trim();
    for (const s of m[1].matchAll(STAMP)) lines.push({ time: Math.max(0, seconds(s[1], s[2], s[3]) - shift), text });
  }
  if (lines.length) return { synced: true, lines: lines.map((l, i) => ({ l, i })).sort((a, b) => a.l.time - b.l.time || a.i - b.i).map((x) => x.l) };

  // chữ thường: bỏ thẻ thông tin, gộp dòng trống liên tiếp, cắt đầu / cuối
  const plain: string[] = [];
  for (const row of rows) {
    if (META.test(row)) continue;
    const t = row.trim();
    if (t || (plain.length && plain[plain.length - 1] !== "")) plain.push(t);
  }
  while (plain[plain.length - 1] === "") plain.pop();
  return { synced: false, lines: plain };
}

/** Chỉ số dòng đang hát = dòng cuối có `time <= t`; -1 nếu chưa tới dòng đầu. `lines` đã sắp theo thời gian. */
export function activeLine(lines: LrcLine[], t: number): number {
  let lo = 0, hi = lines.length - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= t) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found;
}
