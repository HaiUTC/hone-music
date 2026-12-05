import { create } from "zustand";

/** Lyrics toàn màn hình đang mở hay không. */
type State = { open: boolean; show: () => void; hide: () => void };
export const useImmersive = create<State>((set) => ({ open: false, show: () => set({ open: true }), hide: () => set({ open: false }) }));
