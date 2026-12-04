import { create } from "zustand";
import type { PlayerTrack } from "@/domain/types";

export type Repeat = "off" | "all" | "one";

type State = {
  queue: PlayerTrack[];
  index: number;
  playing: boolean;
  volume: number; // 0..1
  shuffle: boolean;
  repeat: Repeat;
  play: (queue: PlayerTrack[], index?: number) => void;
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

export const usePlayer = create<State>((set) => ({
  queue: [],
  index: 0,
  playing: false,
  volume: 1,
  shuffle: false,
  repeat: "off",
  play: (queue, index = 0) => set({ queue, index, playing: queue.length > 0 }),
  toggle: () => set((s) => (s.queue.length ? { playing: !s.playing } : s)),
  pause: () => set({ playing: false }),
  next: (auto = false) =>
    set((s) => {
      const n = s.queue.length;
      if (!n) return s;
      if (s.shuffle && n > 1) {
        let i: number;
        do i = Math.floor(Math.random() * n); while (i === s.index);
        return { index: i, playing: true };
      }
      if (s.index + 1 < n) return { index: s.index + 1, playing: true };
      return auto && s.repeat === "off" ? { playing: false } : { index: 0, playing: true };
    }),
  prev: () => set((s) => (s.queue.length ? { index: (s.index - 1 + s.queue.length) % s.queue.length, playing: true } : s)),
  jump: (i) => set((s) => (i >= 0 && i < s.queue.length ? { index: i, playing: true } : s)),
  remove: (i) => set((s) => (i > s.index && i < s.queue.length ? { queue: s.queue.filter((_, k) => k !== i) } : s)),
  clearNext: () => set((s) => (s.index + 1 < s.queue.length ? { queue: s.queue.slice(0, s.index + 1) } : s)),
  setVolume: (volume) => set({ volume }),
  toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
  cycleRepeat: () => set((s) => ({ repeat: nextRepeat[s.repeat] })),
}));
