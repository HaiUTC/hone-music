import { create } from "zustand";

/** Trình phát toàn màn hình trên iPhone (mở khi chạm mini player). Desktop / iPad không dùng. */
type State = { open: boolean; show: () => void; hide: () => void };
export const useMobilePlayer = create<State>((set) => ({ open: false, show: () => set({ open: true }), hide: () => set({ open: false }) }));
