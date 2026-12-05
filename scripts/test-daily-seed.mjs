// Xáo trộn ổn định theo (user, ngày). Chạy: node scripts/test-daily-seed.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { dayKey, hashSeed, seedFor, mulberry32, seededShuffle } = await import("../src/use-cases/recommend/daily-seed.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const items = Array.from({ length: 20 }, (_, i) => i);
const j = (a) => a.join(",");

check("dayKey theo giờ VN: 16:59 UTC vẫn cùng ngày, 17:00 UTC đã sang ngày mới", dayKey(new Date("2026-12-05T16:59:59Z")) === "2026-12-05" && dayKey(new Date("2026-12-05T17:00:00Z")) === "2026-12-06");
check("dayKey với offset 0 = ngày UTC", dayKey(new Date("2026-12-05T23:59:59Z"), 0) === "2026-12-05");
check("hashSeed ổn định + giá trị cố định (khoá hành vi giữa các phiên bản)", hashSeed("abc") === hashSeed("abc") && hashSeed("") === 0x811c9dc5 && hashSeed("a") === 0xe40c292c);
check("hashSeed luôn là số nguyên không âm 32 bit", [hashSeed("x"), hashSeed("hone|2026-12-05"), hashSeed("tiếng Việt")].every((h) => Number.isInteger(h) && h >= 0 && h < 2 ** 32));
check("mulberry32: cùng hạt giống → cùng dãy; mọi số ∈ [0,1)", (() => { const a = mulberry32(7), b = mulberry32(7); for (let i = 0; i < 100; i++) { const x = a(); if (x !== b() || x < 0 || x >= 1) return false; } return true; })());
check("mulberry32: hạt giống khác → dãy khác", mulberry32(1)() !== mulberry32(2)());

check("cùng (user, ngày) → cùng thứ tự", j(seededShuffle(items, seedFor("u1", "2026-12-05"))) === j(seededShuffle(items, seedFor("u1", "2026-12-05"))));
check("sang ngày mới → thứ tự khác", j(seededShuffle(items, seedFor("u1", "2026-12-05"))) !== j(seededShuffle(items, seedFor("u1", "2026-12-06"))));
check("user khác → thứ tự khác", j(seededShuffle(items, seedFor("u1", "2026-12-05"))) !== j(seededShuffle(items, seedFor("u2", "2026-12-05"))));
check("salt khác (mix khác) → thứ tự khác", j(seededShuffle(items, seedFor("u1", "d", "mix1"))) !== j(seededShuffle(items, seedFor("u1", "d", "mix2"))));
check("là hoán vị: đủ phần tử, không mất không lặp", j([...seededShuffle(items, 123)].sort((a, b) => a - b)) === j(items));
check("không sửa đầu vào (kể cả mảng readonly)", (() => { const a = Object.freeze([...items]); seededShuffle(a, 5); return j(a) === j(items); })());
check("mảng rỗng / một phần tử", seededShuffle([], 1).length === 0 && j(seededShuffle([9], 1)) === "9");
check("thật sự xáo (không giữ nguyên thứ tự) với 20 phần tử", j(seededShuffle(items, 42)) !== j(items));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
