import { create } from "zustand";
import { storedLang, type Lang } from "@/use-cases/translate-lyrics-input";

/**
 * Ngôn ngữ dịch lyrics đang chọn (null = tắt) dùng chung cho panel nhỏ và màn hình toàn màn hình.
 * Lựa chọn được NHỚ trên máy này (localStorage): lần sau mở lyrics tự dịch sang ngôn ngữ đó (bản dịch lưu chung ở server nên không tốn AI lại).
 * `hydrate` đọc lựa chọn cũ SAU khi trang đã gắn (không đọc lúc render → không lệch HTML server). `nonce` tăng khi bấm "Try again".
 */
type State = { lang: Lang | null; nonce: number; set: (lang: Lang | null) => void; retry: () => void; hydrate: () => void };

export const TRANSLATE_LANG_KEY = "hone:translate-lang";

const read = (): Lang | null => { try { return storedLang(localStorage.getItem(TRANSLATE_LANG_KEY)); } catch { return null; } };
const write = (lang: Lang | null) => { try { if (lang) localStorage.setItem(TRANSLATE_LANG_KEY, lang); else localStorage.removeItem(TRANSLATE_LANG_KEY); } catch { /* chế độ riêng tư / hết dung lượng: chỉ mất việc nhớ */ } };

let hydrated = false;
export const useTranslate = create<State>((set) => ({
  lang: null,
  nonce: 0,
  set: (lang) => { hydrated = true; write(lang); set({ lang }); },
  retry: () => set((s) => ({ nonce: s.nonce + 1 })),
  hydrate: () => { if (hydrated) return; hydrated = true; const lang = read(); if (lang) set({ lang }); },
}));
