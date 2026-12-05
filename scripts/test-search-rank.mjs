// Thứ tự kết quả tìm: rank → loại → độ giống → thứ tự gốc. Chạy: node scripts/test-search-rank.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { sortRanked, bestRank, wantsCorrection, KIND_ORDER } = await import("../src/use-cases/search-rank.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const R = (id, kind, rank, score = 0) => ({ id, kind, rank, score });
const ids = (l) => l.map((r) => r.id).join(",");

check("rank nhỏ đứng trước (trùng < bắt đầu < chứa < gần đúng < lyric)", ids(sortRanked([R("lyr", "song", 4), R("fuz", "song", 3), R("con", "song", 2), R("pre", "song", 1), R("eq", "song", 0)])) === "eq,pre,con,fuz,lyr");
check("cùng rank → nghệ sĩ trước bài trước playlist (như bản cũ)", ids(sortRanked([R("p", "playlist", 1), R("s", "song", 1), R("a", "artist", 1)])) === "a,s,p");
check("rank thắng loại: bài trùng hẳn đứng trên nghệ sĩ chỉ 'chứa'", ids(sortRanked([R("a", "artist", 2), R("s", "song", 0)])) === "s,a");
check("cùng rank + loại → score cao trước", ids(sortRanked([R("lo", "song", 3, 0.31), R("hi", "song", 3, 0.8)])) === "hi,lo");
check("hoà hoàn toàn → giữ thứ tự gốc (ổn định)", ids(sortRanked([R("1", "song", 2), R("2", "song", 2), R("3", "song", 2)])) === "1,2,3");
check("không sửa mảng đầu vào", (() => { const a = [R("b", "song", 2), R("a", "song", 0)]; sortRanked(a); return ids(a) === "b,a"; })());
check("KIND_ORDER khớp bản cũ", KIND_ORDER.artist === 0 && KIND_ORDER.song === 1 && KIND_ORDER.playlist === 2);
check("bestRank: nhỏ nhất; rỗng → Infinity", bestRank([R("a", "song", 3), R("b", "song", 1)]) === 1 && bestRank([]) === Infinity);
check("wantsCorrection: 0 kết quả → true", wantsCorrection([]) === true);
check("wantsCorrection: chỉ gần đúng (3) hoặc lyric (4) → true", wantsCorrection([R("a", "song", 3)]) === true && wantsCorrection([R("a", "song", 4), R("b", "song", 3)]) === true);
check("wantsCorrection: có khớp tên (0–2) → false", wantsCorrection([R("a", "song", 3), R("b", "artist", 2)]) === false && wantsCorrection([R("a", "song", 0)]) === false);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
