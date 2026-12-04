// Chạy: node scripts/test-safe-next.mjs (Node >= 22.18)
import { loginPath, safeNext, verifiedPath } from "../src/use-cases/safe-next.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

check("đường dẫn nội bộ giữ nguyên", safeNext("/invite/abc") === "/invite/abc");
check("kèm query giữ nguyên", safeNext("/playlist/1?x=2") === "/playlist/1?x=2");
check("//evil.com bị chặn", safeNext("//evil.com") === "/");
check("URL tuyệt đối bị chặn", safeNext("https://evil.com") === "/");
check("/\\evil.com bị chặn", safeNext("/\\evil.com") === "/");
check("rỗng / không phải chuỗi → mặc định", safeNext("") === "/" && safeNext(null) === "/" && safeNext(undefined) === "/");
check("fallback tuỳ chọn", safeNext("x", "/home") === "/home");
check("verifiedPath: / → trang trơn; link mời → mang next (đã mã hoá)", verifiedPath("/") === "/auth/verified" && verifiedPath("/invite/abc") === "/auth/verified?next=%2Finvite%2Fabc" && verifiedPath("/p?a=1&b=2") === "/auth/verified?next=%2Fp%3Fa%3D1%26b%3D2");
check("loginPath: next an toàn được giữ; rác / open redirect → /login", loginPath("/invite/abc") === "/login?next=%2Finvite%2Fabc" && loginPath("//evil.com") === "/login" && loginPath("https://evil.com") === "/login" && loginPath(undefined) === "/login" && loginPath("/") === "/login");
const back = decodeURIComponent(verifiedPath("/p?a=1&b=2").split("next=")[1]);
check("vòng đi-về: verifiedPath → loginPath trả lại đúng trang", loginPath(back) === "/login?next=%2Fp%3Fa%3D1%26b%3D2", loginPath(back));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
