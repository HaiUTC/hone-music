// MMR: đa dạng + trần nghệ sĩ + loại exclude. Chạy: node scripts/test-mmr.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { mmr } = await import("../src/use-cases/recommend/mmr.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const ids = (l) => l.map((c) => c.id).join("");
const C = (id, score, artistId = null, vec = null) => ({ id, score, artistId, vec });

check("danh sách rỗng / limit 0 → rỗng", mmr([], { limit: 5 }).length === 0 && mmr([C("a", 1)], { limit: 0 }).length === 0);
check("λ = 1: chỉ theo điểm liên quan", ids(mmr([C("a", 0.5), C("b", 0.9), C("c", 0.7)], { limit: 3, lambda: 1, maxPerArtist: Infinity })) === "bca");
check("λ = 0: chỉ theo đa dạng — bài giống bài đã chọn bị đẩy xuống", ids(mmr([C("a", 1, null, [1, 0]), C("b", 0.9, null, [1, 0]), C("c", 0.1, null, [0, 1])], { limit: 3, lambda: 0 })) === "acb");
check("λ = 0.7: bài gần trùng bị hạ, bài khác hẳn lên trước dù điểm thấp hơn", ids(mmr([C("a", 1, null, [1, 0]), C("b", 0.95, null, [1, 0]), C("c", 0.6, null, [0, 1])], { limit: 3 })) === "acb");
check("không lặp id (giữ lần đầu)", ids(mmr([C("a", 1), C("a", 0.9), C("b", 0.5)], { limit: 5, maxPerArtist: Infinity })) === "ab");
check("loại exclude", ids(mmr([C("a", 1), C("b", 0.9), C("c", 0.8)], { limit: 5, exclude: ["b"], maxPerArtist: Infinity })) === "ac");
check("exclude nhận cả Set", ids(mmr([C("a", 1), C("b", 0.9)], { limit: 5, exclude: new Set(["a"]), maxPerArtist: Infinity })) === "b");
check("điểm NaN / Infinity bị bỏ", ids(mmr([C("a", NaN), C("b", Infinity), C("c", 0.5)], { limit: 5, maxPerArtist: Infinity })) === "c");
check("hoà điểm → giữ thứ tự đầu vào (ổn định)", ids(mmr([C("a", 0.5), C("b", 0.5), C("c", 0.5)], { limit: 3, maxPerArtist: Infinity })) === "abc");

const many = (artist, n, base) => Array.from({ length: n }, (_, i) => C(`${artist}${i}`, base - i * 0.01, artist));
check("trần nghệ sĩ: tối đa 2 bài / 10 bài liền nhau", (() => {
  const r = mmr([...many("x", 6, 0.9), ...many("y", 6, 0.5), ...many("z", 6, 0.4)], { limit: 12 });
  for (let i = 0; i + 10 <= r.length; i++) { const w = r.slice(i, i + 10); for (const a of ["x", "y", "z"]) if (w.filter((c) => c.artistId === a).length > 2) return false; }
  return r.length === 6; // 3 nghệ sĩ × 2 trong cửa sổ 10 → chỉ 6 bài
})());
check("catalog ít nghệ sĩ → trả ÍT bài hơn limit, không lặp, không lỗi", (() => { const r = mmr([...many("x", 5, 0.9), ...many("y", 5, 0.5)], { limit: 10 }); return r.length === 4 && new Set(r.map((c) => c.id)).size === 4; })());
check("fillShort: catalog ít nghệ sĩ → vẫn đủ limit, không lặp id, bài thừa xếp sau phần hợp lệ", (() => {
  const r = mmr([...many("x", 5, 0.9), ...many("y", 5, 0.5)], { limit: 10, fillShort: true });
  return r.length === 10 && new Set(r.map((c) => c.id)).size === 10 && ids(r).slice(0, 4).split("").every(Boolean) && r.slice(0, 4).filter((c) => c.artistId === "x").length === 2;
})());
check("fillShort không vượt limit và không đổi kết quả khi đã đủ bài hợp lệ", (() => {
  const mix = [...many("x", 2, 0.9), ...many("y", 2, 0.8), ...many("z", 2, 0.7)];
  return ids(mmr(mix, { limit: 4, fillShort: true })) === ids(mmr(mix, { limit: 4 })) && mmr(mix, { limit: 20, fillShort: true }).length === 6;
})());
check("fillShort tắt (mặc định) vẫn là trần cứng", mmr([...many("x", 5, 0.9), ...many("y", 5, 0.5)], { limit: 10 }).length === 4);
check("maxPerArtist = Infinity tắt trần", mmr(many("x", 5, 0.9), { limit: 5, maxPerArtist: Infinity }).length === 5);
check("cửa sổ trượt: sau khi đủ 10 bài, nghệ sĩ được quay lại", (() => {
  const mix = [...many("x", 3, 0.99), ...Array.from({ length: 12 }, (_, i) => C(`f${i}`, 0.5 - i * 0.01, `f${i}`))];
  const r = mmr(mix, { limit: 15 });
  return ids(r).includes("x2") && r.filter((c) => c.artistId === "x").length === 3;
})());
check("bài không có artistId không bị trần", mmr([C("a", 1), C("b", 0.9), C("c", 0.8)], { limit: 3 }).length === 3);
check("vec thiếu → coi như không trùng, vẫn chọn được", ids(mmr([C("a", 1, null, [1, 0]), C("b", 0.9, null, null)], { limit: 2 })) === "ab");
check("không sửa danh sách đầu vào", (() => { const l = [C("a", 1), C("b", 0.5)]; mmr(l, { limit: 2 }); return l.length === 2 && l[0].id === "a"; })());
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
