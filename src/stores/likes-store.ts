import { create } from "zustand";

/** id các bài user đã thích (nạp 1 lần khi vào app; bấm tim cập nhật ngay, lỗi thì hoàn lại). */
type State = { ids: ReadonlySet<string>; load: (ids: string[]) => void; setLiked: (id: string, liked: boolean) => void; reset: () => void };

export const useLikes = create<State>((set) => ({
  ids: new Set(),
  reset: () => set({ ids: new Set() }),
  load: (ids) => set((s) => ({ ids: new Set([...ids, ...s.ids]) })),
  setLiked: (id, liked) => set((s) => {
    const ids = new Set(s.ids);
    if (liked) ids.add(id); else ids.delete(id);
    return { ids };
  }),
}));
