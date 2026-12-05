import { create } from "zustand";

/**
 * Người dùng hiện tại có Premium không — CHỈ để UX (khoá icon, dialog nâng cấp). Chặn thật nằm ở server (/api/stream + Worker).
 * null = chưa biết (chưa tải xong / chưa đăng nhập) → KHÔNG khoá, để khỏi nháy khoá lúc mới vào app.
 */
type State = { isPremium: boolean | null; set: (v: boolean | null) => void };
export const useEntitlement = create<State>((set) => ({ isPremium: null, set: (isPremium) => set({ isPremium }) }));
