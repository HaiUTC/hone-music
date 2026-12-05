// Trộn gu Blend. Chạy: node scripts/test-blend-merge.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { blendMerge, matchPercent } = await import("../src/use-cases/recommend/blend-merge.ts");
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const s = (a, b, n = 99) => blendMerge(a.split(""), b.split(""), n).join("");

check("xen kẽ A, B, A, B", s("ace", "bdf") === "abcdef");
check("bài cả hai cùng có (a, b, y theo thứ tự của A) lên đầu, rồi mới xen kẽ phần riêng (x của A, z của B)", s("xaby", "bzay") === "abyxz");
check("shared lên đầu đúng thứ tự A", s("pxq", "qzp") === "pqxz");
check("loại trùng, không lặp id", (() => { const r = s("aab", "bba"); return r.length === new Set(r).size && r.length === 2; })());
check("một bên hết thì lấy tiếp bên còn lại", s("abc", "") === "abc" && s("", "xyz") === "xyz" && s("a", "xyz") === "axyz");
check("hai danh sách giống nhau → giữ nguyên", s("abc", "abc") === "abc");
check("hai bên rỗng → rỗng", s("", "") === "");
check("giới hạn limit; limit 0 / âm → rỗng", s("ace", "bdf", 4) === "abcd" && s("ace", "bdf", 0) === "" && blendMerge(["a"], ["b"], -3).length === 0);
check("không sửa đầu vào", (() => { const a = ["a", "b"], b = ["b"]; blendMerge(a, b, 5); return a.join() === "a,b" && b.join() === "b"; })());

check("matchPercent: cùng hướng = 100", matchPercent([1, 2], [2, 4]) === 100);
check("matchPercent: vuông góc = 0, ngược hướng kẹp về 0", matchPercent([1, 0], [0, 1]) === 0 && matchPercent([1, 0], [-1, 0]) === 0);
check("matchPercent: [1,1] vs [1,0] ≈ 71", matchPercent([1, 1], [1, 0]) === 71);
check("matchPercent: thiếu vector hoặc khác chiều → null (không bịa số)", matchPercent(null, [1]) === null && matchPercent([1], undefined) === null && matchPercent([1, 0], [1]) === null);
check("matchPercent: luôn là số nguyên 0..100", (() => { const p = matchPercent([0.3, 0.9, 0.1], [0.5, 0.2, 0.8]); return Number.isInteger(p) && p >= 0 && p <= 100; })());
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
