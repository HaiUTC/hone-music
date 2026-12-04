import { create } from "zustand";

/** Panel lyric (cột bên phải) đang mở hay đóng. */
type State = { open: boolean; toggle: () => void; close: () => void };

export const useLyricsPanel = create<State>((set) => ({
  open: false,
  toggle: () => set((s) => ({ open: !s.open })),
  close: () => set({ open: false }),
}));
