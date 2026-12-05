// Khoảng thời gian thống kê. Chạy: node scripts/test-stats-range.mjs (Node >= 22.18)
import { MAX_LIMIT, MAX_RANGE_DAYS, PRESET_DAYS, bucketFor, bucketLabel, checkRange, clampLimit, presetRange } from "../src/use-cases/stats-range.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const DAY = 86_400_000;
const now = new Date("2026-12-05T15:30:00Z");

check("preset là 7 / 30 / 90", PRESET_DAYS.join() === "7,30,90");
const r7 = presetRange(7, now);
check("7 ngày: [00:00 UTC 29/11, 00:00 UTC 6/12) — tính cả hôm nay", r7.from === "2026-11-29T00:00:00.000Z" && r7.to === "2026-12-06T00:00:00.000Z", JSON.stringify(r7));
check("30 / 90 ngày đúng độ dài", PRESET_DAYS.every((d) => { const r = presetRange(d, now); return (Date.parse(r.to) - Date.parse(r.from)) / DAY === d; }));
check("đúng nửa đêm UTC (00:00:00.000) vẫn tính hôm đó", presetRange(1, new Date("2026-12-05T00:00:00.000Z")).from === "2026-12-05T00:00:00.000Z");
check("cuối ngày UTC (23:59:59.999) vẫn cùng ngày", presetRange(1, new Date("2026-12-05T23:59:59.999Z")).to === "2026-12-06T00:00:00.000Z");
check("preset 400 ngày OK, 401 / 0 / âm / thập phân / NaN → lỗi", presetRange(400, now) && [401, 0, -3, 7.5, NaN].every((d) => { try { presetRange(d, now); return false; } catch (e) { return e instanceof RangeError; } }));

const f = "2026-01-01T00:00:00Z";
check("checkRange hợp lệ → chuẩn hoá ISO", checkRange(f, "2026-02-01T00:00:00Z").ok === true && checkRange(new Date(f), new Date("2026-02-01T00:00:00Z")).from === "2026-01-01T00:00:00.000Z");
check("đúng 400 ngày → ok, quá 400 ngày → chặn", checkRange(f, new Date(Date.parse(f) + MAX_RANGE_DAYS * DAY)).ok === true && checkRange(f, new Date(Date.parse(f) + MAX_RANGE_DAYS * DAY + 1)).ok === false);
check("to ≤ from → chặn", checkRange("2026-02-01T00:00:00Z", f).ok === false && checkRange(f, f).ok === false);
check("ngày rác → chặn, có thông báo", (() => { const r = checkRange("abc", f); return r.ok === false && r.error.length > 0; })());

check("bucket: ≤ 90 ngày theo ngày, dài hơn theo tuần", bucketFor(f, "2026-01-08T00:00:00Z") === "day" && bucketFor(f, new Date(Date.parse(f) + 90 * DAY)) === "day" && bucketFor(f, new Date(Date.parse(f) + 91 * DAY)) === "week" && bucketFor(f, new Date(Date.parse(f) + 400 * DAY)) === "week");

check("clampLimit: 1..100, mặc định 20", clampLimit(5) === 5 && clampLimit(0) === 1 && clampLimit(-9) === 1 && clampLimit(1000) === MAX_LIMIT && clampLimit(7.9) === 7 && clampLimit(undefined) === 20 && clampLimit("9") === 20 && clampLimit(NaN) === 20 && clampLimit(undefined, 50) === 50);

check("nhãn ngày / tuần (UTC)", bucketLabel("2026-12-05T10:00:00Z", "day") === "Dec 5" && bucketLabel("2026-11-30T00:00:00Z", "week") === "Week of Nov 30");
check("nhãn theo múi giờ hiển thị: 23:30 UTC = ngày hôm sau ở Việt Nam", bucketLabel("2026-12-05T23:30:00Z", "day") === "Dec 5" && bucketLabel("2026-12-05T23:30:00Z", "day", "Asia/Ho_Chi_Minh") === "Dec 6");

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
