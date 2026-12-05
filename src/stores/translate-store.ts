import { create } from "zustand";
import type { Lang } from "@/use-cases/translate-lyrics-input";

/** Ngôn ngữ dịch lyrics đang chọn (null = tắt) dùng chung cho panel nhỏ và màn hình toàn màn hình. Chỉ trong phiên (không nhớ lâu: mỗi bài mới đã bật dịch là một lượt AI). `nonce` tăng khi bấm "Try again". */
type State = { lang: Lang | null; nonce: number; set: (lang: Lang | null) => void; retry: () => void };
export const useTranslate = create<State>((set) => ({ lang: null, nonce: 0, set: (lang) => set({ lang }), retry: () => set((s) => ({ nonce: s.nonce + 1 })) }));
