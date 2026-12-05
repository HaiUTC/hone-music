// Đường cong năng lượng + xếp bài. Chạy: node scripts/test-energy-curve.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { targetEnergy, arrange } = await import("../src/use-cases/recommend/energy-curve.ts");
const { SHAPES } = await import("../src/use-cases/recommend/mood-map.ts");
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const ids = (l) => l.map((c) => c.id).join("");
const I = (id, relevance, energy, artistId = null) => ({ id, relevance, energy, artistId });

check("mọi shape, mọi vị trí → trong [0,1]", SHAPES.every((s) => Array.from({ length: 31 }, (_, p) => targetEnergy(s, p, 31)).every((e) => e >= 0 && e <= 1)));
check("độ dài 1 / vị trí ngoài khoảng → không NaN", SHAPES.every((s) => Number.isFinite(targetEnergy(s, 0, 1)) && Number.isFinite(targetEnergy(s, 99, 5)) && Number.isFinite(targetEnergy(s, 0, 0))));
check("arc: vừa → đỉnh ở giữa → xuống", near(targetEnergy("arc", 0, 11), 0.35) && near(targetEnergy("arc", 5, 11), 0.9) && near(targetEnergy("arc", 10, 11), 0.35));
check("workout: tăng rồi giữ ở đỉnh", near(targetEnergy("workout", 0, 11), 0.5) && targetEnergy("workout", 2, 11) < targetEnergy("workout", 4, 11) && near(targetEnergy("workout", 4, 11), 0.95) && near(targetEnergy("workout", 10, 11), 0.95));
check("focus: thấp và phẳng", Array.from({ length: 9 }, (_, p) => targetEnergy("focus", p, 9)).every((e) => e === 0.3));
check("wind-down: giảm dần đều", near(targetEnergy("wind-down", 0, 11), 0.8) && near(targetEnergy("wind-down", 10, 11), 0.2) && Array.from({ length: 10 }, (_, p) => targetEnergy("wind-down", p, 11) > targetEnergy("wind-down", p + 1, 11)).every(Boolean));
check("party: nhiều đỉnh (≥ 2 cực đại cục bộ)", (() => { const e = Array.from({ length: 41 }, (_, p) => targetEnergy("party", p, 41)); let peaks = 0; for (let i = 1; i < e.length - 1; i++) if (e[i] > e[i - 1] && e[i] > e[i + 1]) peaks++; return peaks >= 2; })());

check("pool rỗng / length 0 → rỗng", arrange([], 5, "arc").length === 0 && arrange([I("a", 1, 0.5)], 0, "arc").length === 0);
check("pool nhỏ hơn length → trả hết pool, không lặp", (() => { const r = arrange([I("a", 1, 0.5), I("b", 0.9, 0.5)], 10, "arc"); return r.length === 2 && new Set(ids(r)).size === 2; })());
check("wind-down: năng lượng cao xếp trước, thấp xếp sau (relevance ngang nhau)", ids(arrange([I("a", 0.8, 0.9), I("b", 0.8, 0.5), I("c", 0.8, 0.2)], 3, "wind-down")) === "abc");
check("kết quả không phụ thuộc thứ tự pool khi có tín hiệu energy rõ ràng", ids(arrange([I("c", 0.8, 0.2), I("a", 0.8, 0.9), I("b", 0.8, 0.5)], 3, "wind-down")) === "abc");
check("focus: bài năng lượng thấp được chọn trước dù relevance kém hơn chút", ids(arrange([I("hi", 0.8, 0.9), I("lo", 0.7, 0.3)], 1, "focus")) === "lo");
check("relevance đủ lớn vẫn thắng lệch năng lượng nhỏ", ids(arrange([I("hi", 0.95, 0.4), I("lo", 0.5, 0.3)], 1, "focus")) === "hi");
check("thiếu energy: coi là 0.5 và thua bài có energy ngang nhau", ids(arrange([I("none", 0.8, null), I("has", 0.8, 0.5)], 2, "arc")) === "hasnone");
check("bài thiếu energy vẫn được chọn khi cả pool không có tag", arrange([I("a", 0.9, undefined), I("b", 0.8, null)], 2, "arc").length === 2);
check("cùng nghệ sĩ bị phạt: xen bài nghệ sĩ khác vào giữa", ids(arrange([I("x0", 0.9, 0.5, "x"), I("x1", 0.89, 0.5, "x"), I("y0", 0.85, 0.5, "y")], 3, "arc")) === "x0y0x1");
check("id trùng bị bỏ; relevance NaN bị bỏ", ids(arrange([I("a", 0.9, 0.5), I("a", 0.8, 0.5), I("b", NaN, 0.5), I("c", 0.7, 0.5)], 5, "arc")) === "ac");
check("không sửa pool đầu vào", (() => { const p = [I("a", 0.9, 0.5), I("b", 0.8, 0.5)]; arrange(p, 2, "arc"); return p.length === 2 && p[0].id === "a"; })());
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
