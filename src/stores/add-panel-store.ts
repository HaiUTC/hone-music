import { create } from "zustand";

/** Panel "Add to playlist" (cột bên phải): đang mở cho playlist nào (null = đóng). */
type State = { playlistId: string | null; /** tăng mỗi khi danh sách bài của playlist đổi từ nơi khác (vd. gỡ bài) → panel tải lại dấu ✓ */ version: number; open: (id: string) => void; close: () => void; bump: () => void };

export const useAddPanel = create<State>((set) => ({
  playlistId: null,
  version: 0,
  open: (id) => set({ playlistId: id }),
  close: () => set({ playlistId: null }),
  bump: () => set((s) => ({ version: s.version + 1 })),
}));
