// Reciprocal Rank Fusion + ghim kết quả khớp tên. Chạy: node scripts/test-rrf.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { rrf, pinFirst, aboveMin } = await import("../src/use-cases/rrf.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const ids = (l) => l.map((f) => f.id).join("");
const L = (name, weight, s) => ({ name, weight, ids: s.split("") });

check("một danh sách → giữ nguyên thứ tự", ids(rrf([L("a", 1, "xyz")])) === "xyz");
check("không có danh sách / danh sách rỗng → rỗng", rrf([]).length === 0 && rrf([L("a", 1, "")]).length === 0);
check("điểm = weight / (k + rank), rank từ 1", (() => { const r = rrf([L("a", 2, "x")], 60); return Math.abs(r[0].score - 2 / 61) < 1e-12; })());
check("có mặt ở nhiều danh sách → cộng điểm, đứng trên", ids(rrf([L("a", 1, "xy"), L("b", 1, "yz")])) === "yxz");
check("trọng số lớn thắng", ids(rrf([L("name", 3, "ab"), L("vec", 1, "ba")])) === "ab");
check("id lặp trong cùng danh sách chỉ tính lần đầu", (() => { const r = rrf([L("a", 1, "xxy")]); return ids(r) === "xy" && Math.abs(r[0].score - 1 / 61) < 1e-12 && Math.abs(r[1].score - 1 / 62) < 1e-12; })());
check("hoà điểm → ai xuất hiện trước (theo thứ tự danh sách đưa vào) đứng trước", ids(rrf([L("a", 1, "x"), L("b", 1, "y")])) === "xy");
check("`from` ghi đủ nguồn", (() => { const r = rrf([L("name", 1, "x"), L("lyric", 1, "x")]); return r[0].from.join() === "name,lyric"; })());
check("k lớn → khoảng cách xếp hạng ít quan trọng hơn (vẫn đúng thứ tự)", ids(rrf([L("a", 1, "xyz")], 1000)) === "xyz");
check("không sửa danh sách đầu vào", (() => { const lists = [L("a", 1, "xy")]; rrf(lists); return lists[0].ids.join("") === "xy"; })());

const fused = rrf([L("a", 1, "xyz")]);
check("pinFirst: id ghim lên đầu đúng thứ tự cho trước, phần còn lại giữ thứ tự", ids(pinFirst(["z", "x"], fused)) === "zxy");
check("pinFirst: id ghim chưa có trong fused vẫn được thêm", ids(pinFirst(["q"], fused)) === "qxyz");
check("pinFirst: ghim trùng chỉ tính 1; không ghim → nguyên vẹn", ids(pinFirst(["x", "x"], fused)) === "xyz" && ids(pinFirst([], fused)) === "xyz");
check("aboveMin: bỏ hàng dưới ngưỡng, giữ hàng bằng ngưỡng", aboveMin([{ similarity: 0.29 }, { similarity: 0.3 }, { similarity: 0.9 }], 0.3).length === 2);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
