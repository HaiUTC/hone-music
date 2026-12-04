import { create } from "zustand";

/** Thời điểm đang phát (giây) + hàm tua do thanh player đăng ký — để panel lyric đọc và tua mà không cần giữ thẻ <audio>. */
type State = {
  time: number;
  seek: ((t: number) => void) | null;
  setTime: (t: number) => void;
  setSeek: (fn: ((t: number) => void) | null) => void;
};

export const useClock = create<State>((set) => ({
  time: 0,
  seek: null,
  setTime: (time) => set({ time }),
  setSeek: (seek) => set({ seek }),
}));
