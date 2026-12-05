import { create } from "zustand";

/** Thời điểm đang phát + độ dài bài (giây) + hàm tua do thanh player đăng ký — để panel lyric / màn hình toàn màn hình đọc và tua mà không cần giữ thẻ <audio>. */
type State = {
  time: number;
  duration: number;
  seek: ((t: number) => void) | null;
  setTime: (t: number) => void;
  setDuration: (d: number) => void;
  setSeek: (fn: ((t: number) => void) | null) => void;
};

export const useClock = create<State>((set) => ({
  time: 0,
  duration: 0,
  seek: null,
  setTime: (time) => set({ time }),
  setDuration: (duration) => set({ duration: Number.isFinite(duration) ? duration : 0 }),
  setSeek: (seek) => set({ seek }),
}));
