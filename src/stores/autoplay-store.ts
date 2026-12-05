import { create } from "zustand";

const KEY = "hone.autoplay";

/** Công tắc Autoplay của người dùng (mặc định BẬT; chỉ có tác dụng với Premium). Nhớ trong localStorage; `load()` gọi sau khi mount để không lệch HTML của server. */
type State = { enabled: boolean; load: () => void; set: (v: boolean) => void };

export const useAutoplay = create<State>((set) => ({
  enabled: true,
  load: () => { try { if (localStorage.getItem(KEY) === "0") set({ enabled: false }); } catch { /* trình duyệt chặn localStorage → giữ mặc định */ } },
  set: (enabled) => {
    set({ enabled });
    try { localStorage.setItem(KEY, enabled ? "1" : "0"); } catch { /* không lưu được thì thôi, vẫn đúng trong phiên này */ }
  },
}));
