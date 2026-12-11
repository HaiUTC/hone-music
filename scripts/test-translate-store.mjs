// Store ngôn ngữ dịch: nhớ lựa chọn trong localStorage, đọc lại khi hydrate, chịu được storage hỏng. Chạy: node scripts/test-translate-store.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const KEY = "hone:translate-lang";
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => void mem.set(k, String(v)), removeItem: (k) => void mem.delete(k) };

// 1) có giá trị cũ → hydrate nhận; hydrate lần hai không ghi đè lựa chọn mới
mem.set(KEY, "ja");
let { useTranslate: st } = await import("../src/stores/translate-store.ts?a");
check("lúc tạo store chưa đọc storage (tránh lệch SSR): lang = null", st.getState().lang === null);
st.getState().hydrate();
check("hydrate → nhận ngôn ngữ đã nhớ", st.getState().lang === "ja");
st.getState().set("en");
check("set ghi vào storage + đổi store", mem.get(KEY) === "en" && st.getState().lang === "en");
mem.set(KEY, "ko"); st.getState().hydrate();
check("hydrate lần hai không ghi đè lựa chọn hiện tại", st.getState().lang === "en");
st.getState().set(null);
check("tắt dịch → xoá khỏi storage", !mem.has(KEY) && st.getState().lang === null);

// 2) storage chứa rác → bỏ qua, không ném
mem.set(KEY, "klingon");
({ useTranslate: st } = await import("../src/stores/translate-store.ts?b"));
st.getState().hydrate();
check("giá trị rác trong storage → lang vẫn null", st.getState().lang === null);

// 3) người dùng chọn TRƯỚC khi hydrate chạy → hydrate không đè
mem.set(KEY, "zh");
({ useTranslate: st } = await import("../src/stores/translate-store.ts?c"));
st.getState().set("es"); st.getState().hydrate();
check("chọn trước hydrate: giữ lựa chọn của người dùng", st.getState().lang === "es" && mem.get(KEY) === "es");

// 4) storage ném lỗi (chế độ riêng tư) → vẫn dùng được trong phiên
globalThis.localStorage = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("quota"); }, removeItem() { throw new Error("denied"); } };
({ useTranslate: st } = await import("../src/stores/translate-store.ts?d"));
let threw = false;
try { st.getState().hydrate(); st.getState().set("vi"); st.getState().set(null); st.getState().set("en"); } catch { threw = true; }
check("storage hỏng: không ném, store vẫn đổi được", !threw && st.getState().lang === "en");

// 5) retry tăng nonce
st.getState().retry(); st.getState().retry();
check("retry tăng nonce", st.getState().nonce === 2);

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
