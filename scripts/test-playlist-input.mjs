// Chạy: node scripts/test-playlist-input.mjs (Node >= 22.18)
import { parsePlaylistInput } from "../src/use-cases/playlist-input.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const p = (name, description = "", isPublic = false) => parsePlaylistInput({ name, description, isPublic });

check("tên rỗng → lỗi", "error" in p("   "));
check("tên > 100 ký tự → lỗi", "error" in p("x".repeat(101)));
check("mô tả > 300 ký tự → lỗi", "error" in p("ok", "y".repeat(301)));
const ok = p("  My list  ", "  hello  ", true);
check("cắt khoảng trắng + giữ public", ok.value?.name === "My list" && ok.value.description === "hello" && ok.value.is_public === true, JSON.stringify(ok));
check("mô tả rỗng → null", p("a", "   ").value?.description === null);
check("đúng 100 / 300 ký tự vẫn hợp lệ", !("error" in p("x".repeat(100), "y".repeat(300))));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
