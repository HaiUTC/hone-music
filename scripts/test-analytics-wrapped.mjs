// parseWrapped / getWrapped (Wrapped trong hồ sơ, Plan 7 bước 6) với Supabase GIẢ. Chạy: node scripts/test-analytics-wrapped.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb } from "./lib/fake-sb.mjs";
const { parseWrapped, getWrapped } = await import("../src/use-cases/analytics/get-wrapped.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const NOW = new Date("2026-12-05T10:00:00Z");
const hours = () => Array.from({ length: 24 }, (_, h) => (h === 3 ? 12 : 0));
const raw = (over = {}) => ({
  minutes: 90, plays: 20, tracks: 8, artists: 4,
  topTracks: Array.from({ length: 5 }, (_, i) => ({ id: `t${i}`, title: `Song ${i}`, plays: 9 - i })),
  topArtists: Array.from({ length: 5 }, (_, i) => ({ id: `a${i}`, name: `Artist ${i}`, plays: 9 - i })),
  hoursUtc: hours(), busiestDay: "2026-12-01", topMood: "chill", ...over,
});
let seen;
const sb = (data, o = {}) => fakeSb({}, { rpc: { user_wrapped: (a) => { seen = a; return typeof data === "function" ? data(a) : data; } }, ...o });
const quiet = console.error;

// ── parseWrapped
check("dữ liệu đúng dạng được nhận", parseWrapped(raw())?.plays === 20 && parseWrapped(raw()).topTracks.length === 5 && parseWrapped(raw()).hoursUtc.length === 24);
check("không phải object / null / mảng / chuỗi → null", [null, undefined, "x", 5, [], [raw()]].every((v) => parseWrapped(v) === null));
check("thiếu / sai kiểu số tổng → null", ["minutes", "plays", "tracks", "artists"].every((k) => parseWrapped(raw({ [k]: "5" })) === null && parseWrapped(raw({ [k]: null })) === null && parseWrapped(raw({ [k]: NaN })) === null));
check("hoursUtc sai độ dài / có phần tử không phải số → null", parseWrapped(raw({ hoursUtc: [1, 2] })) === null && parseWrapped(raw({ hoursUtc: Array(24).fill("1") })) === null && parseWrapped(raw({ hoursUtc: null })) === null);
check("topTracks / topArtists có phần tử hỏng hoặc không phải mảng → null", parseWrapped(raw({ topTracks: [{ id: "t", title: "x" }] })) === null && parseWrapped(raw({ topArtists: [null] })) === null && parseWrapped(raw({ topTracks: "x" })) === null && parseWrapped(raw({ topArtists: [{ id: 1, name: "x", plays: 1 }] })) === null);
check("top rỗng hợp lệ", parseWrapped(raw({ topTracks: [], topArtists: [] }))?.topTracks.length === 0);
check("busiestDay sai định dạng → null; mood rỗng / không phải chuỗi → null", parseWrapped(raw({ busiestDay: "yesterday" })).busiestDay === null && parseWrapped(raw({ busiestDay: 5 })).busiestDay === null && parseWrapped(raw({ topMood: "" })).topMood === null && parseWrapped(raw({ topMood: 7 })).topMood === null && parseWrapped(raw({ topMood: null })).topMood === null);
check("chuỗi dài bị cắt (tiêu đề 200, mood 30)", parseWrapped(raw({ topTracks: [{ id: "t", title: "x".repeat(900), plays: 1 }], topMood: "m".repeat(90) })).topTracks[0].title.length === 200 && parseWrapped(raw({ topMood: "m".repeat(90) })).topMood.length === 30);
check("trường thừa (vd. user_id) bị bỏ, không lọt ra ngoài", !J(parseWrapped(raw({ user_id: "secret", extra: 1 }))).includes("secret"));

// ── getWrapped
const prem = await getWrapped(sb(raw()), "year", true, NOW);
check("Premium: đủ bộ (top 5, giờ, ngày, mood), enough=true", prem.ok && prem.premium && prem.enough && prem.data.topTracks.length === 5 && prem.data.topArtists.length === 5 && prem.data.hoursUtc.length === 24 && prem.data.busiestDay === "2026-12-01" && prem.data.topMood === "chill", J(prem));
check("RPC nhận đúng khoảng This year, không có user id", J(seen) === J({ p_from: "2026-01-01T00:00:00.000Z", p_to: "2026-12-06T00:00:00.000Z" }), J(seen));
const free = await getWrapped(sb(raw()), "year", false, NOW);
check("Free: tổng giữ nguyên, top 1, KHÔNG có giờ / ngày / mood", free.ok && !free.premium && free.data.plays === 20 && free.data.topTracks.length === 1 && free.data.topArtists.length === 1 && free.data.hoursUtc.length === 0 && free.data.busiestDay === null && free.data.topMood === null, J(free));
check("Free: dữ liệu Premium KHÔNG nằm trong kết quả trả về (cắt ở server)", !J(free).includes("chill") && !J(free).includes("2026-12-01") && !J(free).includes("Song 1") && !J(free).includes("Artist 1"));
await getWrapped(sb(raw()), "30d", true, NOW);
check("Last 30 days: khoảng 30 ngày", J(seen) === J({ p_from: "2026-11-06T00:00:00.000Z", p_to: "2026-12-06T00:00:00.000Z" }), J(seen));
check("nhãn kỳ", (await getWrapped(sb(raw()), "year", true, NOW)).label === "This year" && (await getWrapped(sb(raw()), "30d", true, NOW)).label === "Last 30 days");
check("ít hơn 5 lượt → enough=false (UI hiện lời nhắn 'Listen a bit more')", (await getWrapped(sb(raw({ plays: 4 })), "year", true, NOW)).enough === false && (await getWrapped(sb(raw({ plays: 5 })), "year", true, NOW)).enough === true);
console.error = () => {};
const errs = [
  await getWrapped(sb(null, { rpc: {} }), "year", true, NOW),
  await getWrapped(sb(() => { throw new Error("boom"); }), "year", true, NOW),
  await getWrapped(sb("garbage"), "year", true, NOW),
  await getWrapped(sb(raw({ plays: "x" })), "year", true, NOW),
];
console.error = quiet;
check("RPC chưa có / ném lỗi / trả rác → ok:false, KHÔNG ném (không làm hỏng trang hồ sơ)", errs.every((r) => r.ok === false && r.label === "This year"), J(errs));

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
