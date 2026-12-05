import { create } from "zustand";

/** Nghe thử bài trong trang quản trị: tách hẳn khỏi player của người dùng (không ghi lượt nghe, không lưu trạng thái, không ảnh hưởng thống kê). */
export type PreviewTrack = { id: string; title: string; artist?: string; src: string };

type State = {
  current: PreviewTrack | null;
  playing: boolean;
  /** Phát bài này (thay bài đang nghe thử, nếu có). Bài không có nguồn → bỏ qua. */
  play: (t: PreviewTrack) => void;
  toggle: () => void;
  stop: () => void;
};

export const useAdminPreview = create<State>((set) => ({
  current: null,
  playing: false,
  play: (t) => { if (t.src) set({ current: t, playing: true }); },
  toggle: () => set((s) => (s.current ? { playing: !s.playing } : s)),
  stop: () => set({ current: null, playing: false }),
}));
