// Chạy: node scripts/test-safe-next.mjs (Node >= 22.18)
import { safeNext } from "../src/use-cases/safe-next.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

check("đường dẫn nội bộ giữ nguyên", safeNext("/invite/abc") === "/invite/abc");
check("kèm query giữ nguyên", safeNext("/playlist/1?x=2") === "/playlist/1?x=2");
check("//evil.com bị chặn", safeNext("//evil.com") === "/");
check("URL tuyệt đối bị chặn", safeNext("https://evil.com") === "/");
check("/\\evil.com bị chặn", safeNext("/\\evil.com") === "/");
check("rỗng / không phải chuỗi → mặc định", safeNext("") === "/" && safeNext(null) === "/" && safeNext(undefined) === "/");
check("fallback tuỳ chọn", safeNext("x", "/home") === "/home");
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
