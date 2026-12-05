// Chọn bài cho Daily Mix. Chạy: node scripts/test-daily-mix-pick.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { pickMix } = await import("../src/use-cases/recommend/daily-mix-pick.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const C = (id, similarity, artistId = null) => ({ id, artistId, similarity });
const S = (...a) => new Set(a);
const none = { liked: S(), played: S(), familiarArtists: S(), seed: 1 };
const win = (ids, artistOf, n = 10, max = 2) => { for (let i = 0; i + n <= ids.length; i++) { const c = {}; for (const id of ids.slice(i, i + n)) { const a = artistOf(id); if (a) c[a] = (c[a] ?? 0) + 1; } if (Object.values(c).some((v) => v > max)) return false; } return true; };

// 12 bài quen (liked, nghệ sĩ khác nhau) + 12 bài mới (nghệ sĩ khác nhau)
const fam = Array.from({ length: 12 }, (_, i) => C(`f${i}`, 0.9 - i * 0.01, `fa${i}`));
const fresh = Array.from({ length: 12 }, (_, i) => C(`n${i}`, 0.8 - i * 0.01, `na${i}`));
const opts = (o = {}) => ({ ...none, liked: S(...fam.map((c) => c.id)), ...o });

const r = pickMix([...fam, ...fresh], opts({ limit: 10 }));
check("đúng limit bài, không lặp", r.length === 10 && new Set(r).size === 10, r.join());
check("~60% quen / 40% mới (6 quen + 4 mới khi limit = 10)", r.filter((i) => i.startsWith("f")).length === 6 && r.filter((i) => i.startsWith("n")).length === 4, r.join());
check("cùng đầu vào + cùng seed → cùng kết quả (không đổi trong ngày)", pickMix([...fam, ...fresh], opts({ limit: 10, seed: 7 })).join() === pickMix([...fam, ...fresh], opts({ limit: 10, seed: 7 })).join());
check("seed khác (ngày khác) → thứ tự / lựa chọn khác với đủ bài", (() => { const seeds = [1, 2, 3, 4, 5, 6, 7, 8]; const outs = new Set(seeds.map((s) => pickMix([...fam, ...fresh], opts({ limit: 10, seed: s, jitter: 0.5 })).join())); return outs.size > 1; })());
check("jitter = 0 → thuần theo độ giống (quen: f0..f5, mới: n0..n3)", [...pickMix([...fam, ...fresh], opts({ limit: 10, jitter: 0 }))].sort().join() === ["f0", "f1", "f2", "f3", "f4", "f5", "n0", "n1", "n2", "n3"].sort().join());

check("thiếu bài mới → bài quen bù cho đủ limit", pickMix(fam, opts({ limit: 10 })).length === 10);
check("thiếu bài quen → bài mới bù cho đủ limit", pickMix(fresh, opts({ limit: 10 })).length === 10);
check("catalog nhỏ hơn limit → trả hết, không lặp", (() => { const x = pickMix([C("a", 0.9, "A"), C("b", 0.8, "B")], { ...none, limit: 30 }); return x.length === 2 && new Set(x).size === 2; })());

check("nghệ sĩ quen (dù bài chưa nghe) thuộc nhóm quen", (() => { const cands = [C("x", 0.9, "ART"), ...fresh]; const x = pickMix(cands, { ...none, familiarArtists: S("ART"), limit: 10, jitter: 0 }); return x.includes("x"); })());
check("bài đã nghe gần đây (played) thuộc nhóm quen", (() => { const cands = [C("p", 0.5, "PA"), ...fresh]; return pickMix(cands, { ...none, played: S("p"), limit: 10, jitter: 0 }).includes("p"); })());

check("trần nghệ sĩ: ≤ 2 bài / 10 bài liền nhau (hard cap) dù một nghệ sĩ có rất nhiều bài hay", (() => { const many = Array.from({ length: 20 }, (_, i) => C(`x${i}`, 0.95 - i * 0.001, "X")); const x = pickMix([...many, ...fresh], { ...none, liked: S(...many.map((c) => c.id)), limit: 14 }); return win(x, (id) => (id.startsWith("x") ? "X" : null)); })());
check("kết quả xếp theo điểm giảm dần, không dồn nhóm quen lên trước nhóm mới (jitter = 0)", (() => { const x = pickMix([...fam, ...fresh], opts({ limit: 10, jitter: 0 })); const sim = new Map([...fam, ...fresh].map((c) => [c.id, c.similarity])); return x.every((id, i) => i === 0 || sim.get(x[i - 1]) >= sim.get(id)); })());
check("trần nghệ sĩ áp dụng XUYÊN HAI NHÓM (1 bài X đã nghe + nhiều bài X chưa nghe → tổng ≤ 2 trong 10 bài liền nhau)", (() => { const xs = [C("xp", 0.95, "X"), ...Array.from({ length: 6 }, (_, i) => C(`xn${i}`, 0.94 - i * 0.001, "X"))]; const x = pickMix([...xs, ...fresh], { ...none, played: S("xp"), limit: 12, jitter: 0 }); return win(x, (id) => (id.startsWith("x") ? "X" : null)); })());
check("bài không có nghệ sĩ không bị trần", pickMix(Array.from({ length: 8 }, (_, i) => C(`z${i}`, 0.9 - i * 0.01, null)), { ...none, limit: 8 }).length === 8);
check("id trùng chỉ một lần; điểm NaN bị bỏ", (() => { const x = pickMix([C("a", 0.9), C("a", 0.5), C("b", NaN), C("c", 0.4)], { ...none, limit: 10 }); return x.sort().join() === "a,c"; })());
check("không có ứng viên / limit 0 → rỗng", pickMix([], { ...none }).length === 0 && pickMix(fam, opts({ limit: 0 })).length === 0);
check("không sửa đầu vào", (() => { const c = [...fam]; pickMix(c, opts({ limit: 5 })); return c.length === 12 && c.every((x, i) => x === fam[i]); })());
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
