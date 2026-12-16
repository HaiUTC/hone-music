// Gom bài theo mood cho Daily Mix. Chạy: node scripts/test-mix-clusters.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { clusterByMood, MOOD_MIX_NAME, MIXED_NAME } = await import("../src/use-cases/recommend/mix-clusters.ts");
const { MOOD_VOCAB } = await import("../src/use-cases/ai-constants.ts");
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
let n = 0;
const T = (moods, count = 1) => Array.from({ length: count }, () => ({ id: `t${n++}`, moods }));
const names = (c) => c.map((x) => x.name).join("|");

check("không có bài → rỗng", clusterByMood([]).length === 0);
check("mỗi mood có tên mix", MOOD_VOCAB.every((m) => MOOD_MIX_NAME[m]));
check("cụm đủ 5 bài giữ nguyên, đặt tên theo mood", (() => { const c = clusterByMood(T(["chill"], 5)); return c.length === 1 && c[0].mood === "chill" && c[0].name === "Chill Mix" && c[0].ids.length === 5; })());
check("cụm 4 bài + không đủ để gộp → bỏ (mix < 5 bài không hiện)", clusterByMood(T(["chill"], 4)).length === 0);
check("cụm nhỏ + bài chưa có tag gộp thành 'Rhythm Mix' nếu đủ 5", (() => { const c = clusterByMood([...T(["chill"], 6), ...T(["romantic"], 2), ...T([], 3)]); return names(c) === `Chill Mix|${MIXED_NAME}` && c[1].ids.length === 5 && c[1].mood === null; })());
check("gộp vẫn < 5 → không hiện cụm gộp", names(clusterByMood([...T(["chill"], 6), ...T(["sad"], 2), ...T([], 1)])) === "Chill Mix");
check("mood ĐẦU TIÊN quyết định cụm", (() => { const c = clusterByMood(T(["sad", "chill"], 5)); return c.length === 1 && c[0].mood === "sad"; })());
check("cụm lớn đứng trước", names(clusterByMood([...T(["sad"], 5), ...T(["chill"], 7)])) === "Chill Mix|Sad Mix");
check("hoà kích thước → theo thứ tự từ vựng mood (chill trước sad)", names(clusterByMood([...T(["sad"], 5), ...T(["chill"], 5)])) === "Chill Mix|Sad Mix");
check("tối đa maxClusters cụm (mặc định 4), cụm gộp bị bỏ nếu hết chỗ", (() => { const c = clusterByMood(["chill", "sad", "happy", "party", "focus"].flatMap((m) => T([m], 5)).concat(T([], 6))); return c.length === 4 && c.every((x) => x.mood !== null); })());
check("còn chỗ thì cụm gộp nằm cuối", (() => { const c = clusterByMood([...T(["chill"], 5), ...T([], 5)]); return c.length === 2 && c[1].mood === null; })());
check("id trùng chỉ tính một lần", (() => { const a = { id: "dup", moods: ["chill"] }; return clusterByMood([a, a, a, ...T(["chill"], 3)]).length === 0; })());
check("mood lạ (ngoài từ vựng) coi như chưa có tag", (() => { const c = clusterByMood(T(["groovy"], 5)); return c.length === 1 && c[0].mood === null; })());
check("mọi cụm trả về ≥ minSize bài và các cụm không chung bài", (() => { const c = clusterByMood([...T(["chill"], 6), ...T(["sad"], 5), ...T(["happy"], 2), ...T([], 4)]); const all = c.flatMap((x) => x.ids); return c.every((x) => x.ids.length >= 5) && new Set(all).size === all.length; })());
check("minSize / maxClusters tuỳ chỉnh", clusterByMood(T(["chill"], 2), { minSize: 2 }).length === 1 && clusterByMood(T(["chill"], 9), { maxClusters: 0 }).length === 0);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
