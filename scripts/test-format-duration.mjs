// Chạy: node scripts/test-format-duration.mjs (Node >= 22.18)
import { formatSaves, formatSongs, formatTotal } from "../src/use-cases/format-duration.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const eq = (n, got, want) => check(n, got === want, `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);

eq("0 giây → rỗng", formatTotal(0), "");
eq("số âm / NaN → rỗng", formatTotal(-5) + formatTotal(NaN), "");
eq("30 giây", formatTotal(30), "30 sec");
eq("59 giây", formatTotal(59), "59 sec");
eq("60 giây → 1 min 0 sec", formatTotal(60), "1 min 0 sec");
eq("45 phút 12 giây", formatTotal(45 * 60 + 12), "45 min 12 sec");
eq("3599 giây → 59 min 59 sec", formatTotal(3599), "59 min 59 sec");
eq("3600 giây → 1 hr 0 min", formatTotal(3600), "1 hr 0 min");
eq("2 giờ 7 phút (ví dụ của Alex)", formatTotal(2 * 3600 + 7 * 60), "2 hr 7 min");
eq("giờ + phút, bỏ giây lẻ", formatTotal(2 * 3600 + 7 * 60 + 59), "2 hr 7 min");
eq("số lẻ làm tròn xuống", formatTotal(59.9), "59 sec");
eq("100 giờ", formatTotal(100 * 3600), "100 hr 0 min");

eq("0 save → ẩn", formatSaves(0), null);
eq("âm / NaN → ẩn", formatSaves(-1) ?? formatSaves(NaN), null);
eq("1 save (số ít)", formatSaves(1), "1 save");
eq("2 saves", formatSaves(2), "2 saves");
eq("ngăn cách hàng nghìn", formatSaves(1362), "1,362 saves");
eq("triệu", formatSaves(1234567), "1,234,567 saves");

eq("31 songs, 2 hr 7 min", formatSongs(31, 2 * 3600 + 7 * 60), "31 songs, 2 hr 7 min");
eq("1 song, 3 min 7 sec", formatSongs(1, 187), "1 song, 3 min 7 sec");
eq("0 songs → không có thời lượng", formatSongs(0, 0), "0 songs");
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
