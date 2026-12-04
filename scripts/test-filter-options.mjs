// Chạy: node scripts/test-filter-options.mjs (Node >= 22.18)
import { filterOptions, fold } from "../src/use-cases/filter-options.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const O = (...labels) => labels.map((label, i) => ({ id: String(i), label }));
const names = (l) => l.map((o) => o.label).join("|");

check("fold: bỏ dấu tiếng Việt, đ → d, hạ chữ thường", fold("  Vũ Đặng Ánh ") === "vu dang anh");
check("rỗng / chỉ khoảng trắng → trả nguyên danh sách", names(filterOptions(O("B", "A"), "")) === "B|A" && names(filterOptions(O("B", "A"), "   ")) === "B|A");
check("không phân biệt hoa thường và dấu: 'vu' khớp 'Vũ', 'DANG' khớp 'Đặng'", names(filterOptions(O("Vũ", "Demo"), "vu")) === "Vũ" && names(filterOptions(O("Đặng Minh", "Zed"), "DANG")) === "Đặng Minh");
check("không khớp → rỗng", filterOptions(O("A", "B"), "zzz").length === 0);
check("đầu tên trước, đầu từ sau, giữa chữ cuối", names(filterOptions(O("Banana", "The Anh", "Anh Tuấn"), "an")) === "Anh Tuấn|The Anh|Banana", names(filterOptions(O("Banana", "The Anh", "Anh Tuấn"), "an")));
check("giữ thứ tự gốc trong cùng nhóm", names(filterOptions(O("Zed Art", "Art One", "Art Two"), "art")) === "Art One|Art Two|Zed Art", names(filterOptions(O("Zed Art", "Art One", "Art Two"), "art")));
check("không sửa mảng đầu vào", (() => { const a = O("B", "A"); filterOptions(a, "a"); return names(a) === "B|A"; })());
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
