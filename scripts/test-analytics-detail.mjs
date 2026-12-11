// getEntityStats / getUserListening / getAuditLog (admin Analytics, bước 3) với Supabase GIẢ. Chạy: node scripts/test-analytics-detail.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb } from "./lib/fake-sb.mjs";
const { getEntityStats, isKind, isUuid } = await import("../src/use-cases/analytics/get-entity-stats.ts");
const { getUserListening } = await import("../src/use-cases/analytics/get-user-listening.ts");
const { getAuditLog, actionLabel } = await import("../src/use-cases/analytics/get-audit-log.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const NOW = new Date("2026-12-05T10:00:00Z");
const id = (x) => `${x.padEnd(8, "0")}-0000-4000-8000-000000000000`;
const [T1, A1, P1, U1, U2, ADM, GONE] = ["a1", "b1", "c1", "d1", "d2", "e1", "f1"].map(id);
const db = () => ({
  tracks: [{ id: T1, title: "Song One", artist_id: A1 }], artists: [{ id: A1, name: "Artist One" }], playlists: [{ id: P1, name: "Playlist One" }],
  profiles: [{ id: U1, display_name: "Una", email: "una@example.com" }, { id: U2, display_name: "Uno", email: "uno@example.com" }, { id: ADM, display_name: "Root", email: "root@example.com" }],
  admin_audit: [
    { id: "x1", admin_id: ADM, action: "view_user_listening", target_user: U1, created_at: "2026-12-04T10:00:00Z" },
    { id: "x2", admin_id: ADM, action: "view_user_listening", target_user: U2, created_at: "2026-12-05T09:00:00Z" },
    { id: "x3", admin_id: null, action: "mystery", target_user: null, created_at: "2026-12-03T09:00:00Z" },
  ],
});
let calls;
const rpc = (over = {}) => ({
  stats_series: (a) => { calls.push(["series", a]); return [
    { bucket: "2026-11-29T00:00:00+00:00", plays: 3, listeners: 2, shares: 1 }, { bucket: "2026-11-30T00:00:00+00:00", plays: "9", listeners: 4, shares: 0 }, { bucket: "2026-12-01T00:00:00+00:00", plays: 0, listeners: 0, shares: 2 }, { bucket: "2026-12-02T00:00:00+00:00", plays: 9, listeners: 1, shares: 0 }]; },
  stats_user_listening: (a) => { calls.push(["listening", a]); return [
    { track_id: T1, track_title: "Song One", played_at: "2026-12-04T08:00:00Z", played_ms: 61000, completed: false, counted: true, source_type: "playlist", total: 2 },
    { track_id: GONE, track_title: null, played_at: "2026-12-03T08:00:00Z", played_ms: "5000", completed: true, counted: false, source_type: null, total: "2" }]; },
  ...over,
});
const sb = (o = {}, r = rpc()) => fakeSb(db(), { rpc: r, ...o });
calls = [];

// ── helpers
check("isKind / isUuid", isKind("track") && isKind("artist") && isKind("playlist") && !isKind("user") && !isKind("") && !isKind(null) && isUuid(T1) && !isUuid("x") && !isUuid(`${T1}x`) && !isUuid(null));

// ── getEntityStats
const track = await getEntityStats(sb(), "track", T1, 7, NOW);
check("bài: tên + nghệ sĩ, 7 ngày giờ VN, bucket day", track.name === "Song One" && track.sub === "Artist One" && track.range.from === "2026-11-28T17:00:00.000Z" && track.range.to === "2026-12-05T17:00:00.000Z" && track.bucket === "day", J(track));
check("tổng plays / shares cộng từ chuỗi; chuỗi số dạng string được ép", track.totals.plays === 21 && track.totals.shares === 3 && track.series[1].plays === 9, J(track.totals));
check("ngày cao điểm: plays lớn nhất; hoà → ngày đầu tiên; ngày 0 lượt không được chọn", J(track.totals.peak) === J({ bucket: "2026-11-30T00:00:00+00:00", plays: 9 }), J(track.totals.peak));
check("stats_series gọi đúng thực thể + id + khoảng", J(calls.at(-1)[1]) === J({ p_entity: "track", p_id: T1, p_from: "2026-11-28T17:00:00.000Z", p_to: "2026-12-05T17:00:00.000Z", p_bucket: "day" }));
const artist = await getEntityStats(sb(), "artist", A1, 30, NOW), pl = await getEntityStats(sb(), "playlist", P1, 90, NOW);
check("nghệ sĩ / playlist: có tên, không có sub", artist.name === "Artist One" && artist.sub === null && pl.name === "Playlist One" && pl.sub === null && calls.at(-1)[1].p_entity === "playlist");
check("không có lượt nghe → peak null, tổng 0", await (async () => { const r = await getEntityStats(sb({}, rpc({ stats_series: () => [{ bucket: "2026-12-01T00:00:00+00:00", plays: 0, listeners: 0, shares: 0 }] })), "track", T1, 7, NOW); return r.totals.peak === null && r.totals.plays === 0; })());
check("thực thể không tồn tại → null (404), KHÔNG gọi RPC", await (async () => { calls = []; const r = await getEntityStats(sb(), "track", GONE, 7, NOW); return r === null && calls.length === 0; })());
check("id không phải uuid → null và KHÔNG gửi truy vấn nào (Postgres sẽ báo lỗi cú pháp uuid → trang lỗi thay vì 404)", await (async () => { const s = sb(); const r = await getEntityStats(s, "artist", "not-a-uuid", 7, NOW); return r === null && s.calls.length === 0; })());
check("loại sai → ném", await (async () => { try { await getEntityStats(sb(), "user", T1, 7, NOW); return false; } catch { return true; } })());
check("lỗi RPC → ném nêu tên hàm", await (async () => { try { await getEntityStats(sb({}, {}), "track", T1, 7, NOW); return false; } catch (e) { return /stats_series/.test(e.message); } })());
check("lỗi đọc bảng → ném", await (async () => { try { await getEntityStats(sb({ fail: { tracks: "boom" } }), "track", T1, 7, NOW); return false; } catch (e) { return /tracks: boom/.test(e.message); } })());

// ── getUserListening
calls = [];
const L = await getUserListening(sb(), U1, NOW);
check("lịch sử nghe: người dùng + tổng + từng dòng (bài đã xoá → '(deleted)', số chuỗi ép số)", L.user.name === "Una" && L.user.email === "una@example.com" && L.total === 2 && L.rows.length === 2 && L.rows[0].title === "Song One" && L.rows[0].source === "playlist" && L.rows[1].title === "(deleted)" && L.rows[1].playedMs === 5000 && L.rows[1].completed === true && L.rows[1].counted === false, J(L));
check("RPC gọi với 90 ngày gần nhất + giới hạn 100", J(calls[0][1]) === J({ p_user: U1, p_from: "2026-09-06T17:00:00.000Z", p_to: "2026-12-05T17:00:00.000Z", p_limit: 100 }), J(calls[0]));
check("người không tồn tại → null và KHÔNG gọi RPC (không để lại vết kiểm toán giả)", await (async () => { calls = []; const r = await getUserListening(sb(), id("f2"), NOW); return r === null && calls.length === 0; })());
check("id sai → null và KHÔNG gửi truy vấn nào", await (async () => { const s = sb(); const r = await getUserListening(s, "x", NOW); return r === null && s.calls.length === 0; })());
check("không có dòng nào: total 0, rows rỗng", await (async () => { const r = await getUserListening(sb({}, rpc({ stats_user_listening: () => [] })), U1, NOW); return r.total === 0 && r.rows.length === 0; })());
check("lỗi RPC (không phải admin) → ném", await (async () => { try { await getUserListening(sb({}, {}), U1, NOW); return false; } catch (e) { return /stats_user_listening/.test(e.message); } })());

// ── getAuditLog
const log = await getAuditLog(sb(), 20);
check("nhật ký: mới nhất trước", J(log.map((r) => r.id)) === J(["x2", "x1", "x3"]), J(log.map((r) => r.id)));
check("nhật ký: tên admin + tên người bị xem; admin đã xoá → '(deleted user)'", log[0].admin === "Root" && log[0].target === "Uno" && log[1].target === "Una" && log[2].admin === "(deleted user)" && log[2].target === null, J(log));
check("giới hạn dòng", (await getAuditLog(sb(), 1)).length === 1 && (await getAuditLog(sb(), 0)).length === 1);
check("nhật ký rỗng: không truy vấn profiles thừa", await (async () => { const d = db(); d.admin_audit = []; const s = fakeSb(d); const r = await getAuditLog(s); return r.length === 0 && !s.calls.some((c) => c.includes("profiles")); })());
check("lỗi đọc nhật ký → ném", await (async () => { try { await getAuditLog(sb({ fail: { admin_audit: "boom" } })); return false; } catch (e) { return /admin_audit: boom/.test(e.message); } })());
check("actionLabel: biết nhãn; lạ → giữ nguyên", actionLabel("view_user_listening") === "Viewed listening history" && actionLabel("mystery") === "mystery");

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
