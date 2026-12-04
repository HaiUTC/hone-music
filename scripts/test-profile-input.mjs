// Chạy: node scripts/test-profile-input.mjs (Node >= 22.18)
import { NAME_MAX, parseProfileName } from "../src/use-cases/profile-input.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const v = (x) => parseProfileName(x).value;

check("tên hợp lệ giữ nguyên (có dấu tiếng Việt)", v("Nguyễn Thanh Hải") === "Nguyễn Thanh Hải");
check("cắt khoảng trắng hai đầu", v("  Hải  ") === "Hải");
check("gộp khoảng trắng / xuống dòng / tab ở giữa", v("Nguyễn \n\t  Hải") === "Nguyễn Hải");
check("rỗng / chỉ khoảng trắng bị từ chối", ["", "   ", "\n\t"].every((x) => "error" in parseProfileName(x)));
check("không phải chuỗi bị từ chối", [null, undefined, 5, {}, ["a"]].every((x) => "error" in parseProfileName(x)));
check(`đúng ${NAME_MAX} ký tự được, ${NAME_MAX + 1} bị từ chối`, !("error" in parseProfileName("a".repeat(NAME_MAX))) && "error" in parseProfileName("a".repeat(NAME_MAX + 1)));
check("độ dài tính sau khi chuẩn hoá (50 chữ + khoảng trắng thừa vẫn được)", !("error" in parseProfileName(`  ${"a".repeat(NAME_MAX)}  `)));
check("NAME_MAX = 50 (khớp check trong migration 0007)", NAME_MAX === 50);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
