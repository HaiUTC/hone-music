// Chip mood → kế hoạch hàng đợi. Chạy: node scripts/test-mood-map.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { planForMood, SHAPES } = await import("../src/use-cases/recommend/mood-map.ts");
const { MOOD_VOCAB } = await import("../src/use-cases/ai-constants.ts");
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

check("mọi mood trong từ vựng đều có kế hoạch", MOOD_VOCAB.every((m) => planForMood(m)));
check("shape luôn thuộc danh sách shape", MOOD_VOCAB.every((m) => SHAPES.includes(planForMood(m).shape)));
check("moods của kế hoạch thuộc từ vựng, mood đầu tiên chính là chip, 1–3 mood", MOOD_VOCAB.every((m) => { const p = planForMood(m); return p.moods[0] === m && p.moods.length >= 1 && p.moods.length <= 3 && p.moods.every((x) => MOOD_VOCAB.includes(x)); }));
check("energyRange hợp lệ: 0 ≤ lo < hi ≤ 1", MOOD_VOCAB.every((m) => { const [lo, hi] = planForMood(m).energyRange; return lo >= 0 && hi <= 1 && lo < hi; }));
check("energetic → workout, cao", planForMood("energetic").shape === "workout" && planForMood("energetic").energyRange[0] >= 0.5);
check("chill → wind-down, thấp", planForMood("chill").shape === "wind-down" && planForMood("chill").energyRange[1] <= 0.5);
check("focus → focus, thấp", planForMood("focus").shape === "focus" && planForMood("focus").energyRange[1] <= 0.5);
check("party → party, cao", planForMood("party").shape === "party" && planForMood("party").energyRange[0] >= 0.5);
check("sad / romantic / nostalgic / dreamy → arc thấp", ["sad", "romantic", "nostalgic", "dreamy"].every((m) => planForMood(m).shape === "arc" && planForMood(m).energyRange[1] <= 0.6));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
