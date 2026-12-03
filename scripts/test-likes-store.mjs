// Chạy: node scripts/test-likes-store.mjs (Node >= 22.18)
import { useLikes } from "../src/stores/likes-store.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const s = () => useLikes.getState();

check("ban đầu rỗng", s().ids.size === 0);
s().load(["a", "b"]); check("load", s().ids.has("a") && s().ids.has("b") && s().ids.size === 2);
s().setLiked("c", true); check("thích bài mới", s().ids.has("c"));
s().setLiked("a", false); check("bỏ thích", !s().ids.has("a") && s().ids.size === 2);
s().setLiked("c", true); check("thích lại bài đã thích: không nhân đôi", s().ids.size === 2);
const before = s().ids; s().setLiked("z", true); check("tạo Set mới (để React nhận ra thay đổi)", s().ids !== before);
s().setLiked("c", false); s().load(["q"]); check("load sau khi thao tác: giữ cả hai", s().ids.has("q") && s().ids.has("b") && s().ids.has("z") && !s().ids.has("c"));
s().reset(); check("reset (đổi tài khoản) xoá hết", s().ids.size === 0);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
