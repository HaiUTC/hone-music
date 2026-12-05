import { create } from "zustand";
import type { PlayerTrack } from "@/domain/types";
import type { Point, Rect } from "@/use-cases/track-menu";

/** Menu của MỘT bài đang mở (chỉ một menu trên cả app). `at`: chuột phải = điểm, nút "…" = hình chữ nhật của nút. `anchor` = phần tử để neo popover "Add to playlist". */
export type MenuTarget = { track: PlayerTrack; at: { point: Point } | { rect: Rect }; anchor: HTMLElement; playlistId?: string | null };
type Picker = { trackId: string; anchor: HTMLElement };

type State = {
  target: MenuTarget | null;
  /** popover "Add to playlist" (mở từ mục menu cùng tên) */
  picker: Picker | null;
  open: (t: MenuTarget) => void;
  close: () => void;
  openPicker: (p: Picker) => void;
  closePicker: () => void;
};

export const useTrackMenu = create<State>((set) => ({
  target: null,
  picker: null,
  open: (target) => set({ target, picker: null }),
  close: () => set({ target: null }),
  openPicker: (picker) => set({ picker, target: null }),
  closePicker: () => set({ picker: null }),
}));

/** `onContextMenu` của một dòng bài: chặn menu của trình duyệt, mở menu bài tại con trỏ. */
export function openTrackMenuAt(e: React.MouseEvent<HTMLElement>, track: PlayerTrack, playlistId?: string | null) {
  e.preventDefault();
  useTrackMenu.getState().open({ track, at: { point: { x: e.clientX, y: e.clientY } }, anchor: e.currentTarget, playlistId });
}
