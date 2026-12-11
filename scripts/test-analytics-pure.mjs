// Plan 7 bước 1 (thuần logic): range-param, delta, mrr, chart-scale, wrapped-period, wrapped-format. Chạy: node scripts/test-analytics-pure.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { parseRangeDays, comparisonRanges } = await import("../src/use-cases/analytics/range-param.ts");
const { delta, formatDelta, completionRate } = await import("../src/use-cases/analytics/delta.ts");
const { monthlyCents, mrrCents, planCounts, subscriberMovement } = await import("../src/use-cases/analytics/mrr.ts");
const { niceMax, yTicks, scalePoints, polyline } = await import("../src/use-cases/analytics/chart-scale.ts");
const { parseWrappedKind, wrappedRange } = await import("../src/use-cases/analytics/wrapped-period.ts");
const { formatListening, dayPartOfHour, topDayPart, enoughForWrapped, trimWrapped } = await import("../src/use-cases/analytics/wrapped-format.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);

// ── range-param
check("range: 7/30/90 hợp lệ", parseRangeDays("7") === 7 && parseRangeDays("30") === 30 && parseRangeDays("90") === 90);
check("range: lạ / thiếu / rác → 30", [undefined, null, "", "0", "8", "365", "-7", "7.5", "abc", " 7", "7 ", 7, {}, []].every((v) => parseRangeDays(v) === 30));
check("range: mảng chuỗi lấy phần tử đầu (?range=7&range=90)", parseRangeDays(["7", "90"]) === 7);
{
  const now = new Date("2026-12-05T10:00:00Z"), { cur, prev } = comparisonRanges(7, now);
  check("kỳ này 7 ngày kết thúc ở đầu ngày VN mai (5/12 17:00Z)", cur.to === "2026-12-05T17:00:00.000Z" && cur.from === "2026-11-28T17:00:00.000Z", J(cur));
  check("kỳ trước liền kề, cùng độ dài, không chồng", prev.to === cur.from && prev.from === "2026-11-21T17:00:00.000Z", J(prev));
  const c90 = comparisonRanges(90, now);
  check("90 ngày: kỳ trước 90 ngày (tổng 180 < 400)", (new Date(c90.prev.to) - new Date(c90.prev.from)) / 86400000 === 90);
}

// ── delta
check("delta: tăng / giảm làm tròn", J(delta(112, 100)) === J({ dir: "up", pct: 12 }) && J(delta(95, 100)) === J({ dir: "down", pct: 5 }) && J(delta(1, 3)) === J({ dir: "down", pct: 67 }));
check("delta: bằng nhau → flat", J(delta(50, 50)) === J({ dir: "flat", pct: null }) || delta(50, 50).dir === "flat");
check("delta: kỳ trước 0, kỳ này >0 → new (không chia cho 0)", J(delta(5, 0)) === J({ dir: "new", pct: null }));
check("delta: 0 → 0 là flat", delta(0, 0).dir === "flat");
check("delta: về 0 → giảm 100%", J(delta(0, 8)) === J({ dir: "down", pct: 100 }));
check("delta: thay đổi nhỏ hơn 0,5% làm tròn về flat", delta(1004, 1000).dir === "flat");
check("delta: NaN / Infinity → flat, không ném", delta(NaN, 5).dir === "flat" && delta(5, Infinity).dir === "flat");
check("formatDelta", formatDelta(delta(112, 100)) === "▲ 12%" && formatDelta(delta(95, 100)) === "▼ 5%" && formatDelta(delta(5, 0)) === "New" && formatDelta(delta(0, 0)) === "—");
check("completionRate: tỉ lệ, 0 lượt → null, kẹp ở 100", completionRate(3, 4) === 75 && completionRate(0, 0) === null && completionRate(9, 4) === 100 && completionRate(0, 5) === 0);

// ── mrr
check("monthlyCents: tháng = giá tháng; năm = giá năm / 12 làm tròn", monthlyCents("individual", "month") === 1290 && monthlyCents("individual", "year") === 1075 && monthlyCents("family", "month") === 2490 && monthlyCents("family", "year") === 2075);
const S = (plan, interval, status, extra = {}) => ({ plan, interval, status, ...extra });
check("mrr: chỉ active + trialing", mrrCents([S("individual", "month", "active"), S("individual", "month", "trialing"), S("individual", "month", "past_due"), S("individual", "month", "canceled"), S("individual", "month", "incomplete")]) === 2580);
check("mrr: gói năm quy ra tháng, Family tính đúng", mrrCents([S("family", "year", "active"), S("individual", "year", "active"), S("family", "month", "active")]) === 2075 + 1075 + 2490);
check("mrr: rỗng = 0; dòng lạ bị bỏ", mrrCents([]) === 0 && mrrCents([S("gold", "month", "active"), S("family", "week", "active")]) === 0);
check("mrr: cancel_at_period_end vẫn tính tới hết kỳ (trạng thái vẫn active)", mrrCents([S("individual", "month", "active", { cancel_at_period_end: true })]) === 1290);
check("planCounts: theo gói × chu kỳ + total, không tính gói hết hạn", J(planCounts([S("individual", "month", "active"), S("individual", "month", "active"), S("family", "year", "trialing"), S("family", "month", "canceled")])) === J({ individual_month: 2, individual_year: 0, family_month: 0, family_year: 1, total: 3 }));
{
  const rows = [
    S("individual", "month", "active", { created_at: "2026-11-20T00:00:00Z", updated_at: "2026-11-20T00:00:00Z" }),
    S("individual", "month", "active", { created_at: "2026-10-01T00:00:00Z" }),
    S("family", "year", "canceled", { created_at: "2026-09-01T00:00:00Z", updated_at: "2026-11-25T00:00:00Z" }),
    S("family", "year", "canceled", { created_at: "2026-09-01T00:00:00Z", updated_at: "2026-10-05T00:00:00Z" }),
    S("bad", "year", "canceled", { created_at: "2026-11-21T00:00:00Z", updated_at: "2026-11-21T00:00:00Z" }),
  ];
  const m = subscriberMovement(rows, "2026-11-06T00:00:00Z", "2026-12-06T00:00:00Z");
  check("subscriberMovement: mới = tạo trong kỳ; huỷ = canceled có updated_at trong kỳ; bỏ dòng lạ", J(m) === J({ added: 1, canceled: 1 }), J(m));
  check("subscriberMovement: biên [from, to) — đúng 'to' không tính, đúng 'from' có tính", subscriberMovement([S("individual", "month", "active", { created_at: "2026-11-06T00:00:00Z" })], "2026-11-06T00:00:00Z", "2026-12-06T00:00:00Z").added === 1 && subscriberMovement([S("individual", "month", "active", { created_at: "2026-12-06T00:00:00Z" })], "2026-11-06T00:00:00Z", "2026-12-06T00:00:00Z").added === 0);
  check("subscriberMovement: thiếu ngày không ném", subscriberMovement([S("individual", "month", "canceled", {})], "2026-11-06T00:00:00Z", "2026-12-06T00:00:00Z").canceled === 0);
}

// ── chart-scale
check("niceMax: 1/2/5 × 10^k", [[0, 1], [-5, 1], [NaN, 1], [1, 1], [1.2, 2], [2, 2], [3, 5], [5, 5], [6, 10], [7, 10], [43, 50], [101, 200], [999, 1000], [0.3, 0.5]].every(([a, b]) => niceMax(a) === b));
check("yTicks: bắt đầu 0, kết thúc niceMax, tăng dần", (() => { const t = yTicks(43); return t[0] === 0 && t.at(-1) === 50 && t.every((v, i) => i === 0 || v > t[i - 1]); })(), J(yTicks(43)));
check("yTicks: max rất nhỏ (0 / 1) không ra vạch lẻ hay trùng", J(yTicks(0)) === J([0, 1]) && J(yTicks(1)) === J([0, 1]), J([yTicks(0), yTicks(1)]));
check("yTicks: 100 với 4 khoảng → 0,25,50,75,100", J(yTicks(100)) === J([0, 25, 50, 75, 100]));
check("scalePoints: rỗng → []", scalePoints([], 100, 50).length === 0);
check("scalePoints: một điểm đặt giữa", J(scalePoints([5], 100, 50, 10)) === J([{ x: 50, y: 25 }]));
check("scalePoints: toàn 0 → nằm đáy, không NaN", scalePoints([0, 0, 0], 100, 50).every((p) => p.y === 50 && Number.isFinite(p.x)));
check("scalePoints: x chia đều 0..w, y đảo (max ở đỉnh)", (() => { const p = scalePoints([0, 10, 5], 100, 50, 10); return p[0].x === 0 && p[1].x === 50 && p[2].x === 100 && p[0].y === 50 && p[1].y === 0 && p[2].y === 25; })());
check("scalePoints: giá trị âm / NaN coi như 0", scalePoints([-3, NaN, 4], 10, 10, 4).map((p) => p.y).join() === "10,10,0");
check("polyline: chuỗi 'x,y x,y'", polyline([{ x: 0, y: 50 }, { x: 33.333333, y: 0 }]) === "0,50 33.33,0");

// ── wrapped-period
check("wrapped kind: 30d / year, thiếu / lạ → year", parseWrappedKind("30d") === "30d" && parseWrappedKind("year") === "year" && [undefined, "", "x", "30D", 5].every((v) => parseWrappedKind(v) === "year") && parseWrappedKind(["30d", "year"]) === "30d");
{
  const r = wrappedRange("year", new Date("2026-12-05T10:00:00Z"));
  check("This year: từ 1/1 giờ VN (31/12 17:00Z) đến đầu ngày VN mai", r.from === "2025-12-31T17:00:00.000Z" && r.to === "2026-12-05T17:00:00.000Z", J(r));
  const jan1 = wrappedRange("year", new Date("2026-01-01T00:30:00Z"));
  check("This year đúng ngày 1/1: chỉ một ngày", jan1.from === "2025-12-31T17:00:00.000Z" && jan1.to === "2026-01-01T17:00:00.000Z", J(jan1));
  const dec31 = wrappedRange("year", new Date("2027-12-31T16:59:59Z")); // 23:59:59 ngày 31/12 giờ VN
  check("This year cuối năm: không vượt 400 ngày", (new Date(dec31.to) - new Date(dec31.from)) / 86400000 <= 400 && dec31.to === "2027-12-31T17:00:00.000Z", J(dec31));
  const leap = wrappedRange("year", new Date("2028-12-31T12:00:00Z"));
  check("năm nhuận 366 ngày vẫn ≤ 400", (new Date(leap.to) - new Date(leap.from)) / 86400000 === 366, J(leap));
  const eve = wrappedRange("year", new Date("2025-12-31T18:00:00Z")); // 01:00 ngày 1/1/2026 ở VN: đã là năm mới
  check("This year: đêm giao thừa UTC đã là năm mới ở VN", eve.from === "2025-12-31T17:00:00.000Z" && eve.to === "2026-01-01T17:00:00.000Z", J(eve));
  const d30 = wrappedRange("30d", new Date("2026-12-05T10:00:00Z"));
  check("Last 30 days: 30 ngày kết thúc đầu ngày mai", d30.from === "2026-11-05T17:00:00.000Z" && d30.to === "2026-12-05T17:00:00.000Z", J(d30));
  const early = wrappedRange("30d", new Date("2026-01-10T10:00:00Z"));
  check("Last 30 days đầu năm: lùi sang năm trước", early.from === "2025-12-11T17:00:00.000Z", J(early));
}

// ── wrapped-format
check("formatListening", formatListening(0) === "0m" && formatListening(-5) === "0m" && formatListening(NaN) === "0m" && formatListening(29_000) === "<1m" && formatListening(30_000) === "1m" && formatListening(45 * 60_000) === "45m" && formatListening((12 * 60 + 30) * 60_000) === "12h 30m" && formatListening(2 * 3_600_000) === "2h" && formatListening(60 * 60_000) === "1h");
check("dayPartOfHour: biên 4/5, 11/12, 17/18, 21/22", [[4, "Night"], [5, "Morning"], [11, "Morning"], [12, "Afternoon"], [17, "Afternoon"], [18, "Evening"], [21, "Evening"], [22, "Night"], [0, "Night"], [23, "Night"]].every(([h, p]) => dayPartOfHour(h) === p));
const hrs = (m) => { const a = new Array(24).fill(0); for (const [h, n] of Object.entries(m)) a[h] = n; return a; };
check("topDayPart: giờ UTC 3 + múi giờ VN (+420) = 10h sáng → Morning", topDayPart(hrs({ 3: 10 }), 420) === "Morning");
check("topDayPart: cùng dữ liệu, UTC (0) → 3h = Night", topDayPart(hrs({ 3: 10 }), 0) === "Night");
check("topDayPart: múi giờ âm (-300) và vòng qua nửa đêm", topDayPart(hrs({ 2: 4 }), -300) === "Evening" && topDayPart(hrs({ 23: 4 }), 420) === "Morning" && topDayPart(hrs({ 20: 4 }), 420) === "Night");
check("topDayPart: cộng dồn nhiều giờ trong cùng khung", topDayPart(hrs({ 1: 3, 2: 3, 8: 5 }), 0) === "Night" && topDayPart(hrs({ 1: 1, 2: 1, 8: 5 }), 0) === "Morning");
check("topDayPart: hoà → theo thứ tự cố định Morning > Afternoon > Evening > Night", topDayPart(hrs({ 8: 5, 14: 5, 19: 5, 23: 5 }), 0) === "Morning" && topDayPart(hrs({ 14: 5, 19: 5, 23: 5 }), 0) === "Afternoon" && topDayPart(hrs({ 19: 5, 23: 5 }), 0) === "Evening");
check("topDayPart: không có lượt / mảng sai độ dài / số rác → null", topDayPart(hrs({}), 0) === null && topDayPart([1, 2], 0) === null && topDayPart(hrs({ 5: NaN, 6: -3 }), 0) === null);
check("enoughForWrapped: cần ≥ 5 lượt", !enoughForWrapped(4) && enoughForWrapped(5) && !enoughForWrapped(0));
{
  const W = { minutes: 90, plays: 20, tracks: 8, artists: 4, topTracks: Array.from({ length: 8 }, (_, i) => ({ id: `t${i}`, title: `T${i}`, plays: 9 - i })), topArtists: Array.from({ length: 7 }, (_, i) => ({ id: `a${i}`, name: `A${i}`, plays: 9 - i })), hoursUtc: hrs({ 3: 20 }), busiestDay: "2026-12-01", topMood: "Chill" };
  const f = trimWrapped(W, false), p = trimWrapped(W, true);
  check("trimWrapped Free: tổng giữ nguyên, top 1, KHÔNG có dữ liệu Premium", f.minutes === 90 && f.plays === 20 && f.tracks === 8 && f.artists === 4 && f.topTracks.length === 1 && f.topArtists.length === 1 && f.topTracks[0].id === "t0" && f.hoursUtc.length === 0 && f.busiestDay === null && f.topMood === null, J(f));
  check("trimWrapped Premium: top 5, giữ giờ / ngày / mood", p.topTracks.length === 5 && p.topArtists.length === 5 && p.hoursUtc.length === 24 && p.busiestDay === "2026-12-01" && p.topMood === "Chill" && p.topTracks[4].id === "t4");
  check("trimWrapped: không sửa đầu vào, danh sách ngắn hơn giới hạn không lỗi", W.topTracks.length === 8 && trimWrapped({ ...W, topTracks: [], topArtists: [] }, true).topTracks.length === 0);
  check("trimWrapped Free: JSON không chứa chuỗi 'Chill' hay ngày (chắc chắn không lọt xuống client)", !J(f).includes("Chill") && !J(f).includes("2026-12-01") && !J(f).includes("T1"));
}

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
