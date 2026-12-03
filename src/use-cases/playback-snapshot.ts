import type { PlayerTrack } from "@/domain/types";

export type Repeat = "off" | "all" | "one";

/** Ảnh chụp trạng thái nghe nhạc để lưu lại và khôi phục lần sau: hàng đợi, bài đang nghe, thời điểm (giây), âm lượng, shuffle, repeat. */
export type Snapshot = { queue: PlayerTrack[]; index: number; time: number; volume: number; shuffle: boolean; repeat: Repeat };

/** Hàng đợi dài (vd. cả playlist nghìn bài) chỉ lưu một "cửa sổ" quanh bài đang nghe để IndexedDB không phình. */
export const MAX_QUEUE = 200;
const BEFORE = 20;

type Live = Omit<Snapshot, "time">;

/** null nếu không có gì để lưu (hàng đợi rỗng / index sai). */
export function makeSnapshot(s: Live, time: number): Snapshot | null {
  if (!s.queue.length || !Number.isInteger(s.index) || s.index < 0 || s.index >= s.queue.length) return null;
  const start = s.queue.length > MAX_QUEUE ? Math.max(0, Math.min(s.index - BEFORE, s.queue.length - MAX_QUEUE)) : 0;
  return {
    queue: s.queue.slice(start, start + MAX_QUEUE),
    index: s.index - start,
    time: Number.isFinite(time) && time > 0 ? time : 0,
    volume: s.volume, shuffle: s.shuffle, repeat: s.repeat,
  };
}

const isTrack = (t: unknown): t is PlayerTrack => {
  const x = t as Record<string, unknown> | null;
  return !!x && ["id", "title", "artist", "artistHref", "src"].every((k) => typeof x[k] === "string" && x[k] !== "" || k === "artist" && typeof x[k] === "string")
    && (x.cover === null || typeof x.cover === "string");
};

/** Dữ liệu đọc từ IndexedDB có thể cũ / hỏng → kiểm tra chặt, không hợp lệ thì bỏ (null). */
export function parseSnapshot(raw: unknown): Snapshot | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || !Array.isArray(r.queue) || !r.queue.length || r.queue.length > MAX_QUEUE || !r.queue.every(isTrack)) return null;
  const n = r.queue.length;
  return {
    queue: r.queue as PlayerTrack[],
    index: Number.isInteger(r.index) && (r.index as number) >= 0 && (r.index as number) < n ? (r.index as number) : 0,
    time: typeof r.time === "number" && Number.isFinite(r.time) && r.time > 0 ? r.time : 0,
    volume: typeof r.volume === "number" && r.volume >= 0 && r.volume <= 1 ? r.volume : 1,
    shuffle: r.shuffle === true,
    repeat: r.repeat === "all" || r.repeat === "one" ? r.repeat : "off",
  };
}
