// Loại mix Made for you. Chạy: node scripts/test-mix-kind.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { parseMixKind, dailyKind, needsPremium, MIX } = await import("../src/use-cases/recommend/mix-kind.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const j = JSON.stringify;

check("daily-mix-1..4 → daily, index 0..3", [1, 2, 3, 4].every((n) => j(parseMixKind(`daily-mix-${n}`)) === j({ type: "daily", index: n - 1 })));
check("discover / release-radar", parseMixKind("discover").type === "discover" && parseMixKind("release-radar").type === "radar");
check("sai: daily-mix-0, -5, -01, -10, rỗng, hoa, thêm đuôi, sai kiểu, __proto__", ["daily-mix-0", "daily-mix-5", "daily-mix-01", "daily-mix-10", "", "Daily-Mix-1", "daily-mix-1/", "daily-mix-1 ", 5, null, undefined, {}, "__proto__"].every((v) => parseMixKind(v) === null));
check("dailyKind khứ hồi với parseMixKind", [0, 1, 2, 3].every((i) => parseMixKind(dailyKind(i)).index === i));
check("Radar miễn phí; Daily Mix + Discover cần Premium", !needsPremium({ type: "radar" }) && needsPremium({ type: "discover" }) && needsPremium({ type: "daily", index: 0 }));
check("hằng số hợp lý: ≥ 5 bài mới hiện, 60% quen, tối đa 4 mix", MIX.minTracks === 5 && MIX.familiarShare === 0.6 && MIX.maxDaily === 4 && MIX.limit === 30);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
