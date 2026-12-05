// getOverview (admin Analytics) với Supabase GIẢ: ô số + so kỳ trước, chuỗi, top có tên, lỗi RPC. Chạy: node scripts/test-analytics-overview.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb } from "./lib/fake-sb.mjs";
const { getOverview } = await import("../src/use-cases/analytics/get-overview.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const NOW = new Date("2026-12-05T10:00:00Z");
const [T1, T2, T3, A1, A2, P1, P2] = ["t1", "t2", "t3", "a1", "a2", "p1", "p2"].map((x) => `${x.padEnd(8, "0")}-0000-4000-8000-000000000000`);

const db = () => ({
  tracks: [{ id: T1, title: "Song One", artist_id: A1 }, { id: T2, title: "Song Two", artist_id: A2 }], // T3 đã bị xoá
  artists: [{ id: A1, name: "Artist One" }, { id: A2, name: "Artist Two" }],
  playlists: [{ id: P1, name: "Playlist One" }],
});
const seen = [];
const rpcs = (over = {}) => ({
  stats_overview: (a) => { seen.push(["overview", a]); return a.p_from === "2026-11-29T00:00:00.000Z" ? [{ plays: 112, listeners: 40, skips: 20, completions: 80, shares: 5 }] : [{ plays: 100, listeners: 50, skips: 20, completions: 60, shares: 0 }]; },
  stats_series: (a) => { seen.push(["series", a]); return [{ bucket: "2026-11-29T00:00:00+00:00", plays: 10, listeners: 4, shares: 1 }, { bucket: "2026-11-30T00:00:00+00:00", plays: "7", listeners: 3, shares: 0 }]; },
  stats_top: (a) => { seen.push(["top", a]); return a.p_entity === "track" ? [{ id: T1, plays: 9, listeners: 4, shares: 2 }, { id: T3, plays: 3, listeners: 1, shares: 0 }] : a.p_entity === "artist" ? [{ id: A1, plays: 12, listeners: 5, shares: 2 }] : [{ id: P1, plays: 6, listeners: 3, shares: 1 }, { id: P2, plays: 1, listeners: 1, shares: 0 }]; },
  ...over,
});
const run = (d = 7, o = {}, rp = rpcs()) => getOverview(fakeSb(db(), { rpc: rp, ...o }), d, NOW);

const o = await run(7);
const card = (k) => o.cards.find((c) => c.key === k);
check("khoảng: 7 ngày tới đầu ngày UTC mai, bucket theo ngày", o.days === 7 && o.range.from === "2026-11-29T00:00:00.000Z" && o.range.to === "2026-12-06T00:00:00.000Z" && o.bucket === "day", J(o.range));
check("ô Plays / Listeners / Shares / Skips có giá trị + so kỳ trước", card("plays").value === 112 && J(card("plays").delta) === J({ dir: "up", pct: 12 }) && card("listeners").value === 40 && J(card("listeners").delta) === J({ dir: "down", pct: 20 }) && card("shares").value === 5 && card("shares").delta.dir === "new" && card("skips").value === 20 && card("skips").delta.dir === "flat", J(o.cards));
check("ô Skips: tăng là xấu (goodWhen = down); các ô khác tăng là tốt", card("skips").goodWhen === "down" && ["plays", "listeners", "shares", "completion"].every((k) => card(k).goodWhen === "up"));
check("tỉ lệ nghe hết = completions / (plays + skips) = 80/132 → 61%, không so kỳ trước", card("completion").value === 61 && card("completion").unit === "%" && card("completion").delta === null, J(card("completion")));
check("gọi stats_overview đúng 2 lần: kỳ này và kỳ trước liền kề", J(seen.filter((x) => x[0] === "overview").map((x) => x[1].p_from).sort()) === J(["2026-11-22T00:00:00.000Z", "2026-11-29T00:00:00.000Z"]));
check("chuỗi theo ngày; giá trị chuỗi số ép về số", o.series.length === 2 && o.series[1].plays === 7 && o.series[0].bucket.startsWith("2026-11-29"));
check("stats_series: toàn hệ thống ('all', id null), bucket day", J(seen.find((x) => x[0] === "series")[1]) === J({ p_entity: "all", p_id: null, p_from: "2026-11-29T00:00:00.000Z", p_to: "2026-12-06T00:00:00.000Z", p_bucket: "day" }));
check("top bài: có tên bài + nghệ sĩ; bài đã xoá hiện '(deleted)'", J(o.top.track.map((r) => [r.name, r.sub])) === J([["Song One", "Artist One"], ["(deleted)", null]]), J(o.top.track));
check("top nghệ sĩ + playlist có tên; playlist đã xoá '(deleted)'", o.top.artist[0].name === "Artist One" && o.top.playlist[0].name === "Playlist One" && o.top.playlist[1].name === "(deleted)");
check("số liệu từng dòng top được giữ", J([o.top.track[0].plays, o.top.track[0].listeners, o.top.track[0].shares]) === J([9, 4, 2]));
check("stats_top gọi cho 3 loại, giới hạn 10", J(seen.filter((x) => x[0] === "top").map((x) => x[1].p_entity).sort()) === J(["artist", "playlist", "track"]) && seen.filter((x) => x[0] === "top").every((x) => x[1].p_limit === 10));
check("có dữ liệu → hasData", o.hasData === true);

const c90 = await run(90), c30 = await run(30);
check("90 ngày vẫn theo ngày; 30 ngày cũng vậy", c90.bucket === "day" && c30.bucket === "day" && c90.range.from === "2026-09-07T00:00:00.000Z");

// chưa có dữ liệu
const empty = await run(30, {}, rpcs({ stats_overview: () => [{ plays: 0, listeners: 0, skips: 0, completions: 0, shares: 0 }], stats_top: () => [], stats_series: () => [] }));
check("không có gì: hasData=false, top rỗng, tỉ lệ null, không chia cho 0", empty.hasData === false && empty.top.track.length === 0 && empty.cards.find((c) => c.key === "completion").value === null && empty.cards.every((c) => c.delta === null || c.delta.dir === "flat"), J(empty.cards));
const none = await run(30, {}, rpcs({ stats_overview: () => [], stats_top: () => [], stats_series: () => [] }));
check("RPC trả mảng rỗng (không có dòng): coi như 0, không ném", none.hasData === false && none.cards[0].value === 0);
const onlyShares = await run(30, {}, rpcs({ stats_overview: () => [{ plays: 0, listeners: 0, skips: 0, completions: 0, shares: 3 }], stats_top: () => [], stats_series: () => [] }));
check("chỉ có chia sẻ vẫn tính là có dữ liệu", onlyShares.hasData === true);
const big = await run(7, {}, rpcs({ stats_overview: () => [{ plays: "123456", listeners: "7", skips: null, completions: undefined, shares: "0" }] }));
check("bigint dạng chuỗi / null / undefined được ép số an toàn", big.cards[0].value === 123456 && big.cards[3].value === 0);

// lỗi
check("RPC không có (admin chưa chạy migration / không phải admin) → ném lỗi rõ tên hàm", await (async () => { try { await getOverview(fakeSb(db(), { rpc: {} }), 7, NOW); return false; } catch (e) { return /stats_/.test(e.message); } })());
check("lỗi đọc bảng tên → ném, nêu tên bảng", await (async () => { try { await run(7, { fail: { tracks: "boom" } }); return false; } catch (e) { return /tracks: boom/.test(e.message); } })());
check("lỗi đọc nghệ sĩ → ném", await (async () => { try { await run(7, { fail: { artists: "boom" } }); return false; } catch (e) { return /artists: boom/.test(e.message); } })());

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
