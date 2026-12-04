// Chạy: node scripts/test-cover-image.mjs (Node >= 22.18)
import { wideCrop, WIDE_PIXELS, squareCrop, COVER_PIXELS } from "../src/use-cases/cover-image.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

check("ảnh ngang 4000×3000 → cắt vuông 3000 ở giữa, thu về 800", eq(squareCrop(4000, 3000), { sx: 500, sy: 0, side: 3000, out: COVER_PIXELS }));
check("ảnh dọc 3000×4000 → cắt vuông giữa theo chiều dọc", eq(squareCrop(3000, 4000), { sx: 0, sy: 500, side: 3000, out: COVER_PIXELS }));
check("ảnh vuông 1000×1000 → giữ nguyên vùng, thu về 800", eq(squareCrop(1000, 1000), { sx: 0, sy: 0, side: 1000, out: 800 }));
check("ảnh nhỏ 300×200 → không phóng to (out = 200)", eq(squareCrop(300, 200), { sx: 50, sy: 0, side: 200, out: 200 }));
check("kích thước lẻ vẫn ra số nguyên", Object.values(squareCrop(1001, 600)).every(Number.isInteger));
check("max tuỳ chọn", squareCrop(2000, 2000, 512).out === 512);
check("16:9: ảnh 1920×1080 giữ nguyên vùng (không rớt 1919), thu về 1600×900", eq(wideCrop(1920, 1080), { sx: 0, sy: 0, w: 1920, h: 1080, outW: 1600, outH: 900 }));
check("16:9: ảnh 4:3 4000×3000 → cắt trên / dưới ở giữa", eq(wideCrop(4000, 3000), { sx: 0, sy: 375, w: 4000, h: 2250, outW: 1600, outH: 900 }));
check("16:9: ảnh siêu rộng 4000×1000 → cắt hai bên ở giữa", eq(wideCrop(4000, 1000), { sx: 1111, sy: 0, w: 1777, h: 1000, outW: 1600, outH: 900 }));
check("16:9: ảnh dọc 1000×2000 → cắt dải ngang ở giữa", eq(wideCrop(1000, 2000), { sx: 0, sy: 719, w: 1000, h: 562, outW: 1000, outH: 563 }));
check("16:9: ảnh nhỏ 320×180 không phóng to", eq(wideCrop(320, 180), { sx: 0, sy: 0, w: 320, h: 180, outW: 320, outH: 180 }));
check("16:9: kích thước lẻ vẫn ra số nguyên, tỉ lệ ≈ 16:9", [wideCrop(1001, 777), wideCrop(1234, 5678), wideCrop(3, 2)].every((c) => Object.values(c).every(Number.isInteger) && Math.abs(c.w / c.h - 16 / 9) < 0.05 || c.w < 20));
check("16:9: không vượt WIDE_PIXELS", wideCrop(9000, 9000).outW === WIDE_PIXELS);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
