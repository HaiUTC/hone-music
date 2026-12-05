import { create } from "zustand";

/** Dialog "Premium required". `reason` = câu ngắn nói vì sao hiện (tên bài / tính năng); bỏ trống = câu chung. */
type State = { open: boolean; reason: string | null; show: (reason?: string | null) => void; hide: () => void };
export const useUpgrade = create<State>((set) => ({
  open: false,
  reason: null,
  show: (reason = null) => set({ open: true, reason }),
  hide: () => set({ open: false }),
}));
