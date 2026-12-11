// Khoảng thời gian thống kê. Chạy: node scripts/test-stats-range.mjs (Node >= 22.18)
import { MAX_LIMIT, MAX_RANGE_DAYS, PRESET_DAYS, bucketFor, bucketLabel, checkRange, clampLimit, presetRange } from "../src/use-cases/stats-range.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const DAY = 86_400_000;
const now = new Date("2026-12-05T15:30:00Z");

check("preset là 7 / 30 / 90", PRESET_DAYS.join() === "7,30,90");
const r7 = presetRange(7, now);
check("7 ngày (giờ VN): [00:00 VN 29/11, 00:00 VN 6/12) = [28/11 17:00Z, 5/12 17:00Z) — tính cả hôm nay", r7.from === "2026-11-28T17:00:00.000Z" && r7.to === "2026-12-05T17:00:00.000Z", JSON.stringify(r7));
check("30 / 90 ngày đúng độ dài", PRESET_DAYS.every((d) => { const r = presetRange(d, now); return (Date.parse(r.to) - Date.parse(r.from)) / DAY === d; }));
check("đúng nửa đêm VN (17:00:00.000Z) đã là ngày mới", presetRange(1, new Date("2026-12-05T17:00:00.000Z")).from === "2026-12-05T17:00:00.000Z" && presetRange(1, new Date("2026-12-05T17:00:00.000Z")).to === "2026-12-06T17:00:00.000Z");
check("1ms trước nửa đêm VN (16:59:59.999Z) vẫn là ngày cũ", presetRange(1, new Date("2026-12-05T16:59:59.999Z")).to === "2026-12-05T17:00:00.000Z" && presetRange(1, new Date("2026-12-05T16:59:59.999Z")).from === "2026-12-04T17:00:00.000Z");
check("23:30 UTC đã là sáng hôm sau ở VN: ngày thống kê là ngày VN", presetRange(1, new Date("2026-12-05T23:30:00Z")).from === "2026-12-05T17:00:00.000Z");
check("preset 400 ngày OK, 401 / 0 / âm / thập phân / NaN → lỗi", presetRange(400, now) && [401, 0, -3, 7.5, NaN].every((d) => { try { presetRange(d, now); return false; } catch (e) { return e instanceof RangeError; } }));

const f = "2026-01-01T00:00:00Z";
check("checkRange hợp lệ → chuẩn hoá ISO", checkRange(f, "2026-02-01T00:00:00Z").ok === true && checkRange(new Date(f), new Date("2026-02-01T00:00:00Z")).from === "2026-01-01T00:00:00.000Z");
check("đúng 400 ngày → ok, quá 400 ngày → chặn", checkRange(f, new Date(Date.parse(f) + MAX_RANGE_DAYS * DAY)).ok === true && checkRange(f, new Date(Date.parse(f) + MAX_RANGE_DAYS * DAY + 1)).ok === false);
check("to ≤ from → chặn", checkRange("2026-02-01T00:00:00Z", f).ok === false && checkRange(f, f).ok === false);
check("ngày rác → chặn, có thông báo", (() => { const r = checkRange("abc", f); return r.ok === false && r.error.length > 0; })());

check("bucket: ≤ 90 ngày theo ngày, dài hơn theo tuần", bucketFor(f, "2026-01-08T00:00:00Z") === "day" && bucketFor(f, new Date(Date.parse(f) + 90 * DAY)) === "day" && bucketFor(f, new Date(Date.parse(f) + 91 * DAY)) === "week" && bucketFor(f, new Date(Date.parse(f) + 400 * DAY)) === "week");

check("clampLimit: 1..100, mặc định 20", clampLimit(5) === 5 && clampLimit(0) === 1 && clampLimit(-9) === 1 && clampLimit(1000) === MAX_LIMIT && clampLimit(7.9) === 7 && clampLimit(undefined) === 20 && clampLimit("9") === 20 && clampLimit(NaN) === 20 && clampLimit(undefined, 50) === 50);

check("nhãn ngày / tuần (giờ VN): bucket bắt đầu 00:00 VN = 17:00Z hôm trước", bucketLabel("2026-12-04T17:00:00Z", "day") === "Dec 5" && bucketLabel("2026-11-29T17:00:00Z", "week") === "Week of Nov 30");
check("truyền múi giờ khác: 23:30 UTC vẫn là Dec 5 ở UTC, Dec 6 ở VN", bucketLabel("2026-12-05T23:30:00Z", "day", "UTC") === "Dec 5" && bucketLabel("2026-12-05T23:30:00Z", "day") === "Dec 6");

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
