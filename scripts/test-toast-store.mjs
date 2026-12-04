// Chạy: node scripts/test-toast-store.mjs (Node >= 22.18)
import { toast, useToastStore } from "../src/stores/toast-store.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const msg = () => useToastStore.getState().message;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

check("ban đầu không có thông báo", msg() === "");
toast("Artist added", 60); check("toast() hiện thông báo", msg() === "Artist added");
await wait(100); check("tự tắt sau thời gian đã đặt", msg() === "");
toast("A", 80); await wait(50); toast("B", 80); await wait(50);
check("toast mới thay cái cũ và làm mới đồng hồ (A không tắt B sớm)", msg() === "B", msg());
await wait(60); check("rồi B cũng tự tắt", msg() === "");
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
