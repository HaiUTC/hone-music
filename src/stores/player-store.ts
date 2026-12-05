import { create } from "zustand";
import type { PlaySource, PlayerTrack } from "@/domain/types";
import { useEntitlement } from "@/stores/entitlement-store";
import { useUpgrade } from "@/stores/upgrade-store";
import { isLocked, nextPlayableIndex, playableIndexFrom } from "@/use-cases/is-locked";

export type Repeat = "off" | "all" | "one";

type State = {
  queue: PlayerTrack[];
  index: number;
  playing: boolean;
  volume: number; // 0..1
  shuffle: boolean;
  repeat: Repeat;
  /** Nơi hàng đợi này được phát từ đó (thống kê); null = không rõ → "other". */
  source: PlaySource | null;
  /** source tuỳ chọn: bài phát từ playlist / nghệ sĩ / tìm kiếm… (chỉ để thống kê, không đổi cách phát). */
  play: (queue: PlayerTrack[], index?: number, source?: PlaySource | null) => void;
  toggle: () => void;
  pause: () => void;
  /** auto = bài vừa hết; hết hàng đợi + repeat off thì dừng. */
  next: (auto?: boolean) => void;
  prev: () => void;
  /** Phát bài ở vị trí i của hàng đợi. */
  jump: (i: number) => void;
  /** Gỡ bài sắp phát ở vị trí i (chỉ bài phía sau bài đang phát). */
  remove: (i: number) => void;
  /** Xoá hết các bài sắp phát, giữ bài đang phát. */
  clearNext: () => void;
  setVolume: (v: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
};

const nextRepeat: Record<Repeat, Repeat> = { off: "all", all: "one", one: "off" };

// Bài Premium bị khoá với người Free: play / next / prev / jump nhảy qua chúng; không còn bài nào nghe được → mở dialog nâng cấp.
// (Chỉ UX — server chặn thật. Chưa biết quyền = null → không khoá gì, hành vi y như cũ.)
const premium = () => useEntitlement.getState().isPremium;
const upgrade = (reason?: string) => useUpgrade.getState().show(reason);

export const usePlayer = create<State>((set, get) => ({
  queue: [],
  index: 0,
  playing: false,
  volume: 1,
  shuffle: false,
  repeat: "off",
  source: null,
  play: (queue, index = 0, source = null) => {
    if (queue.length && isLocked(queue[index], premium())) {
      const i = playableIndexFrom(queue, index, 1, premium(), true); // "Play all" mà bài đầu bị khoá → bắt đầu ở bài nghe được đầu tiên
      if (i === -1) return upgrade(`"${queue[index].title}" is for Premium members.`);
      index = i;
    }
    set({ queue, index, source, playing: queue.length > 0 });
  },
  toggle: () => set((s) => (s.queue.length ? { playing: !s.playing } : s)),
  pause: () => set({ playing: false }),
  next: (auto = false) => {
    const { queue, index, shuffle, repeat } = get();
    const n = queue.length;
    if (!n) return;
    const prem = premium();
    if (shuffle && n > 1) {
      const pool = queue.map((_, i) => i).filter((i) => i !== index && !isLocked(queue[i], prem));
      if (!pool.length) return auto ? set({ playing: false }) : upgrade();
      return set({ index: pool[Math.floor(Math.random() * pool.length)], playing: true });
    }
    const i = nextPlayableIndex(queue, index, 1, prem);
    if (i !== -1) return set({ index: i, playing: true });
    if (auto && repeat === "off") return set({ playing: false });
    const first = playableIndexFrom(queue, 0, 1, prem); // hết hàng đợi → quay về bài nghe được đầu tiên
    if (first === -1) return auto ? set({ playing: false }) : upgrade();
    set({ index: first, playing: true });
  },
  prev: () => {
    const { queue, index } = get();
    if (!queue.length) return;
    const i = nextPlayableIndex(queue, index, -1, premium(), true);
    if (i !== -1) set({ index: i, playing: true });
  },
  jump: (i) => {
    const { queue } = get();
    if (!(i >= 0 && i < queue.length)) return;
    if (isLocked(queue[i], premium())) return upgrade(`"${queue[i].title}" is for Premium members.`);
    set({ index: i, playing: true });
  },
  remove: (i) => set((s) => (i > s.index && i < s.queue.length ? { queue: s.queue.filter((_, k) => k !== i) } : s)),
  clearNext: () => set((s) => (s.index + 1 < s.queue.length ? { queue: s.queue.slice(0, s.index + 1) } : s)),
  setVolume: (volume) => set({ volume }),
  toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
  cycleRepeat: () => set((s) => ({ repeat: nextRepeat[s.repeat] })),
}));
