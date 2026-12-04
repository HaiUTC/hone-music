import { create } from "zustand";

export type RightPanel = "now-playing" | "lyrics" | "queue";

/** Cột bên phải do thanh player điều khiển (now playing / lyric / hàng đợi): chỉ một cái mở tại một thời điểm, null = đóng. */
type State = { panel: RightPanel | null; toggle: (p: RightPanel) => void; close: () => void };

export const useRightPanel = create<State>((set) => ({
  panel: null,
  toggle: (p) => set((s) => ({ panel: s.panel === p ? null : p })),
  close: () => set({ panel: null }),
}));
