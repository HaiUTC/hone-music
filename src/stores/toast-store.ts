import { create } from "zustand";

export const TOAST_MS = 2500;
type State = { message: string; show: (message: string, ms?: number) => void };

let timer: ReturnType<typeof setTimeout> | undefined;

/** Thông báo toàn cục: gọi `toast("…")` ở bất kỳ đâu (kể cả khi component gọi đã đóng / bị xoá); `<Toaster />` ở layout hiển thị. */
export const useToastStore = create<State>((set) => ({
  message: "",
  show: (message, ms = TOAST_MS) => {
    clearTimeout(timer);
    set({ message });
    timer = setTimeout(() => set({ message: "" }), ms);
  },
}));
export const toast = (message: string, ms?: number) => useToastStore.getState().show(message, ms);
