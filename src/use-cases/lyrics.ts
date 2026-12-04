/** Lyric: nhận dạng LRC có mốc thời gian + chọn / xếp hạng kết quả tìm từ LRCLIB. Thuần logic. */

/** Có ít nhất một dòng bắt đầu bằng mốc `[mm:ss]` / `[mm:ss.xx]` → lyric đồng bộ (LRC). */
export const isSyncedLyrics = (text: string) => /^\s*\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/m.test(text);

export type LyricsHit = {
  id: number; trackName: string; artistName: string; duration: number;
  syncedLyrics?: string; plainLyrics?: string;
};

/** Item thô của LRCLIB `/api/search` → hit gọn. Bài không có lời (instrumental / rỗng) → null. */
export function toHit(raw: unknown): LyricsHit | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r.id !== "number" || typeof r.trackName !== "string") return null;
  const synced = typeof r.syncedLyrics === "string" && isSyncedLyrics(r.syncedLyrics) ? r.syncedLyrics : undefined;
  const plain = typeof r.plainLyrics === "string" && r.plainLyrics.trim() ? r.plainLyrics : undefined;
  if (!synced && !plain) return null;
  return { id: r.id, trackName: r.trackName, artistName: typeof r.artistName === "string" ? r.artistName : "", duration: typeof r.duration === "number" ? r.duration : 0, syncedLyrics: synced, plainLyrics: plain };
}

/** Synced > Plain. */
export const pickLyrics = (h: LyricsHit): { text: string; kind: "synced" | "plain" } =>
  h.syncedLyrics ? { text: h.syncedLyrics, kind: "synced" } : { text: h.plainLyrics ?? "", kind: "plain" };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Có Synced trước Plain; trong cùng nhóm: đúng nghệ sĩ trước, rồi thời lượng gần file nhất. Ổn định với phần còn lại. */
export function rankLyrics(hits: LyricsHit[], want: { artist?: string; duration?: number }): LyricsHit[] {
  const artist = want.artist ? norm(want.artist) : "";
  const key = (h: LyricsHit) => {
    const a = norm(h.artistName);
    return [h.syncedLyrics ? 0 : 1, artist && (a === artist || a.includes(artist) || artist.includes(a)) ? 0 : 1, want.duration ? Math.abs(h.duration - want.duration) : 0];
  };
  return hits.map((h, i) => ({ h, k: key(h), i })).sort((x, y) => x.k[0] - y.k[0] || x.k[1] - y.k[1] || x.k[2] - y.k[2] || x.i - y.i).map((x) => x.h);
}
