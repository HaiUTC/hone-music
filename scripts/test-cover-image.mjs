// Chạy: node scripts/test-cover-image.mjs (Node >= 22.18)
import { squareCrop, COVER_PIXELS } from "../src/use-cases/cover-image.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

check("ảnh ngang 4000×3000 → cắt vuông 3000 ở giữa, thu về 800", eq(squareCrop(4000, 3000), { sx: 500, sy: 0, side: 3000, out: COVER_PIXELS }));
check("ảnh dọc 3000×4000 → cắt vuông giữa theo chiều dọc", eq(squareCrop(3000, 4000), { sx: 0, sy: 500, side: 3000, out: COVER_PIXELS }));
check("ảnh vuông 1000×1000 → giữ nguyên vùng, thu về 800", eq(squareCrop(1000, 1000), { sx: 0, sy: 0, side: 1000, out: 800 }));
check("ảnh nhỏ 300×200 → không phóng to (out = 200)", eq(squareCrop(300, 200), { sx: 50, sy: 0, side: 200, out: 200 }));
check("kích thước lẻ vẫn ra số nguyên", Object.values(squareCrop(1001, 600)).every(Number.isInteger));
check("max tuỳ chọn", squareCrop(2000, 2000, 512).out === 512);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
