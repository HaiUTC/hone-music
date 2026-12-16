// Blend (createBlendInvite + acceptBlend) với Supabase GIẢ (không DB thật, không AI). Chạy: node scripts/test-blend.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb, lit } from "./lib/fake-sb.mjs";
const { createBlendInvite, acceptBlend, revokeBlendInvite } = await import("../src/use-cases/recommend/blend.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const NOW = new Date("2026-12-05T12:00:00Z");
const ago = (d) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const M = "emb-1";
const V = (dir, i = 0) => { const a = new Array(1536).fill(0); a[dir] = 1; a[3] = i * 0.02; return a; };
let seq = 0;
const quiet = console.error; // use-case ghi console.error khi hoàn tác: giữ đầu ra test gọn
const T = (id, o = {}) => ({ id, title: id, is_public: true, ...o });

/** A thích a1..a5 + s1 s2 (chung); B thích b1..b5 + s1 s2. Cùng hướng vector 0 (hợp gu cao), riêng tư: p1 (của A). */
function world(over = {}) {
  const like = (u, t, d = 1) => ({ user_id: u, track_id: t, created_at: ago(d + seq++ * 0.001), tracks: { artist_id: `art-${t}` } });
  const ids = ["a1", "a2", "a3", "a4", "a5", "b1", "b2", "b3", "b4", "b5", "s1", "s2", "x1"];
  const db = {
    tracks: [...ids.map((i) => T(i)), T("p1", { is_public: false })],
    track_embeddings: [...ids, "p1"].map((id, i) => ({ track_id: id, model: M, embedding: lit(V(0, i)) })),
    likes: [...["a1", "a2", "a3", "a4", "a5", "s1", "s2"].map((t) => like("A", t)), ...["b1", "b2", "b3", "b4", "b5", "s1", "s2"].map((t) => like("B", t))],
    play_events: [], artist_follows: [],
    public_profiles: [{ id: "A", display_name: "An", is_hone: false }, { id: "B", display_name: "Bình", is_hone: false }, { id: "C", display_name: "Chi", is_hone: false }, { id: "H", display_name: "Rhythm", is_hone: true }],
    blends: [], playlists: [], playlist_tracks: [], playlist_members: [],
    ...over,
  };
  return db;
}
let uuid = 0;
const mk = (db, opts = {}) => fakeSb(db, { defaults: { blends: () => ({ code: `code-${++uuid}`, status: "pending", expires_at: new Date(NOW.getTime() + 7 * 86_400_000).toISOString(), playlist_id: null, match_percent: null, accepted_at: null }) }, ...opts });
const invite = (db, o = {}) => createBlendInvite(mk(db), { inviterId: "A", targetId: "B", now: NOW, ...o });
const accept = (db, code, userId = "B", opts = {}, now = NOW) => acceptBlend(mk(db, opts), { code, userId, model: M, now });

// ═══ createBlendInvite
{
  const db = world();
  const r = await invite(db);
  check("tạo lời mời: trả mã, hàng pending gửi đúng B, hạn 7 ngày", "code" in r && r.reused === false && db.blends.length === 1 && db.blends[0].inviter_id === "A" && db.blends[0].target_id === "B" && db.blends[0].status === "pending" && Date.parse(db.blends[0].expires_at) - NOW.getTime() === 7 * 86_400_000, J([r, db.blends]));
  const again = await invite(db);
  check("bấm lại → dùng lại ĐÚNG mã cũ, không tạo hàng mới", "code" in again && again.reused === true && again.code === r.code && db.blends.length === 1);
  check("mời người khác (C) → lời mời riêng", "code" in (await invite(db, { targetId: "C" })) && db.blends.length === 2);
}
check("tự mời chính mình → self, không tạo gì", await (async () => { const db = world(); const r = await invite(db, { targetId: "A" }); return r.code === "self" && db.blends.length === 0; })());
check("người nhận không tồn tại → no_user", (await invite(world(), { targetId: "ghost" })).code === "no_user");
check("tài khoản Rhythm (admin) → no_user", (await invite(world(), { targetId: "H" })).code === "no_user");
{
  const db = world(); const r1 = await invite(db);
  const later = new Date(NOW.getTime() + 8 * 86_400_000);
  const r2 = await invite(db, { now: later });
  check("lời mời cũ quá hạn: đánh dấu expired, tạo mã MỚI", "code" in r2 && r2.code !== r1.code && r2.reused === false && db.blends.filter((b) => b.status === "expired").length === 1 && db.blends.filter((b) => b.status === "pending").length === 1, J(db.blends));
}
{
  const db = world({ blends: [{ id: "old", inviter_id: "B", target_id: "A", status: "accepted", playlist_id: "pl-9", accepted_at: ago(1) }] });
  const r = await invite(db);
  check("hai người đã có Blend (dù B là người mời) → already + trả playlistId để mở", r.code === "already" && r.playlistId === "pl-9" && db.blends.length === 1, J(r));
}
check("lỗi DB khi tạo → failed, không ném ra ngoài", await (async () => { console.error = () => {}; const r = await createBlendInvite(mk(world(), { fail: { blends: { insert: "boom" } } }), { inviterId: "A", targetId: "B", now: NOW }); console.error = quiet; return r.code === "failed"; })());

// ═══ acceptBlend
console.error = () => {}; // (các nhánh lỗi cố ý ghi log)
let db = world(); const { code } = await invite(db);
let r = await accept(db, code);
console.error = quiet;
const pl = db.playlists[0], pts = db.playlist_tracks.filter((x) => x.playlist_id === pl?.id).sort((a, b) => (a.added_at < b.added_at ? -1 : 1)).map((x) => x.track_id);
check("nhận thành công: trả playlistId + % hợp gu (hai người cùng hướng vector → 100)", "playlistId" in r && r.playlistId === pl.id && r.matchPercent === 100, J(r));
check("playlist: chủ = người mời (A), PRIVATE, tên 'An + Bình', có mô tả", pl.owner_id === "A" && pl.is_public === false && pl.name === "An + Bình" && /An and Bình/.test(pl.description), J(pl));
check("người nhận (B) là thành viên playlist", db.playlist_members.some((m) => m.playlist_id === pl.id && m.user_id === "B"));
check("bài CHUNG (s1, s2) đứng đầu, rồi xen kẽ A, B…; không lặp; không có bài riêng tư p1 hay bài không ai thích (x1)", J(pts.slice(0, 2).sort()) === J(["s1", "s2"]) && new Set(pts).size === pts.length && pts.length === 12 && !pts.includes("p1") && !pts.includes("x1"), J(pts));
check("xen kẽ: sau bài chung là a, b, a, b…", /^a/.test(pts[2]) && /^b/.test(pts[3]) && /^a/.test(pts[4]) && /^b/.test(pts[5]), J(pts));
check("hàng blend: accepted, gắn playlist + match_percent + accepted_at", db.blends[0].status === "accepted" && db.blends[0].playlist_id === pl.id && db.blends[0].match_percent === 100 && db.blends[0].accepted_at === NOW.toISOString(), J(db.blends[0]));
const re = await accept(db, code);
check("B mở lại link đã nhận → done + playlistId (không tạo thêm playlist)", re.code === "done" && re.playlistId === pl.id && db.playlists.length === 1, J(re));
check("người lạ (C) thử link đã nhận → invalid, không lộ playlist", await (async () => { const x = await accept(db, code, "C"); return x.code === "invalid" && x.playlistId === undefined; })());

// ── từ chối
{
  const d = world(); const { code: c } = await invite(d);
  const snap = J(d);
  check("người lạ (C) dùng link của B → invalid, KHÔNG đổi gì", (await accept(d, c, "C")).code === "invalid" && J(d) === snap);
  check("người mời (A) tự nhận → self, KHÔNG đổi gì", (await accept(d, c, "A")).code === "self" && J(d) === snap);
  check("mã không tồn tại → invalid", (await accept(d, "khong-co")).code === "invalid" && J(d) === snap);
  check("quá hạn → expired, KHÔNG đổi gì", (await accept(d, c, "B", {}, new Date(NOW.getTime() + 8 * 86_400_000))).code === "expired" && J(d) === snap);
}
{
  const d = world({ blends: [{ id: "old", inviter_id: "B", target_id: "A", status: "accepted", playlist_id: "pl-9", accepted_at: ago(2) }] });
  d.blends.push({ id: "b2", code: "c2", inviter_id: "A", target_id: "B", status: "pending", expires_at: new Date(NOW.getTime() + 86_400_000).toISOString(), playlist_id: null });
  const r2 = await accept(d, "c2");
  check("cặp đã có Blend (qua lời mời ngược chiều) → already, không tạo playlist thứ hai", r2.code === "already" && r2.playlistId === "pl-9" && d.playlists.length === 0 && d.blends[1].status === "pending", J(r2));
}

// ── không đủ gu
{
  const d = world({ likes: world().likes.filter((l) => l.user_id === "A" || ["b1", "b2"].includes(l.track_id)) });
  const { code: c } = await invite(d);
  const x = await accept(d, c);
  check("B chỉ thích 2 bài (< 3) → not_enough; lời mời GIỮ NGUYÊN pending, chưa tạo playlist (thử lại được)", x.code === "not_enough" && d.blends[0].status === "pending" && d.playlists.length === 0, J([x, d.blends[0]]));
}
{
  const same = ["s1", "s2", "a1"]; const base = world();
  const d = world({ likes: base.likes.filter((l) => same.includes(l.track_id)).flatMap((l) => [l.user_id === "A" ? l : { ...l, user_id: "A" }, { ...l, user_id: "B" }]).filter((l, i, arr) => arr.findIndex((m) => m.user_id === l.user_id && m.track_id === l.track_id) === i) });
  const { code: c } = await invite(d);
  check("cả hai chỉ cùng thích đúng 3 bài (hợp 3 < 5 bài) → not_enough", (await accept(d, c)).code === "not_enough" && d.playlists.length === 0);
}
{
  const d = world({ tracks: world().tracks.map((t) => (["a1", "a2", "a3"].includes(t.id) ? { ...t, is_public: false } : t)) });
  const { code: c } = await invite(d);
  check("A có 3 bài thích nhưng toàn bài private (còn a4, a5, s1, s2 công khai): vẫn đủ, bài private KHÔNG vào playlist", await (async () => { const x = await accept(d, c); const ids = d.playlist_tracks.map((t) => t.track_id); return "playlistId" in x && !ids.some((i) => ["a1", "a2", "a3"].includes(i)); })());
}
{
  const d = world({ track_embeddings: [] });
  const { code: c } = await invite(d);
  const x = await accept(d, c);
  check("chưa có embedding nào → vẫn tạo Blend, match_percent = null (không bịa số)", "playlistId" in x && x.matchPercent === null && d.blends[0].match_percent === null, J(x));
}
{
  const d = world({ track_embeddings: world().track_embeddings.map((e) => (e.track_id.startsWith("b") ? { ...e, embedding: lit(V(5, 1)) } : e)) });
  const d2 = world({ likes: world().likes.filter((l) => l.user_id === "A").concat(world().likes.filter((l) => l.user_id === "B" && l.track_id.startsWith("b")).map((l) => l)), track_embeddings: d.track_embeddings });
  const { code: c } = await invite(d2);
  const x = await accept(d2, c);
  check("hai gu trực giao (A hướng 0, B hướng 5) → 0%", "playlistId" in x && x.matchPercent < 40, J(x));
}

// ── lỗi giữa chừng → hoàn tác
console.error = () => {};
{
  const d = world(); const { code: c } = await invite(d);
  const x = await accept(d, c, "B", { fail: { playlist_tracks: { insert: "fk boom" } } });
  check("chèn bài lỗi → failed; không còn playlist nào; lời mời trở lại pending (thử lại được)", x.code === "failed" && d.playlists.length === 0 && d.blends[0].status === "pending" && d.blends[0].accepted_at === null, J([x, d.playlists, d.blends[0]]));
  check("sau khi hoàn tác, bấm nhận lại (không lỗi) → thành công", "playlistId" in (await accept(d, c)));
}
{
  const d = world(); const { code: c } = await invite(d);
  const x = await accept(d, c, "B", { fail: { playlist_members: { insert: "no perm" } } });
  check("thêm thành viên lỗi → failed; playlist vừa tạo bị xoá; lời mời về pending", x.code === "failed" && d.playlists.length === 0 && d.blends[0].status === "pending", J([x, d.playlists, d.blends[0]]));
}
{
  const d = world(); const { code: c } = await invite(d);
  const x = await accept(d, c, "B", { fail: { blends: { select: "db down" } } });
  check("DB lỗi khi đọc lời mời → failed (không ném ra ngoài)", x.code === "failed");
}
console.error = quiet;

// ── hai lần nhận cùng lúc
{
  const d = world(); const { code: c } = await invite(d);
  console.error = () => {};
  const [r1, r2] = await Promise.all([accept(d, c), accept(d, c)]);
  console.error = quiet;
  const wins = [r1, r2].filter((x) => "playlistId" in x).length;
  check("hai lần bấm nhận cùng lúc: đúng MỘT thắng, đúng một playlist", wins === 1 && d.playlists.length === 1 && d.blends[0].status === "accepted", J([r1.code ?? "ok", r2.code ?? "ok", d.playlists.length]));
}

// thu hồi lời mời đang chờ
{
  const db = world({ blends: [
    { id: "p1", inviter_id: "A", target_id: "B", status: "pending", code: "c-ab", expires_at: ago(-3), playlist_id: null },
    { id: "p2", inviter_id: "A", target_id: "C", status: "pending", code: "c-ac", expires_at: ago(-3), playlist_id: null },
    { id: "p3", inviter_id: "B", target_id: "A", status: "pending", code: "c-ba", expires_at: ago(-3), playlist_id: null },
    { id: "d1", inviter_id: "A", target_id: "H", status: "accepted", code: "c-ah", expires_at: ago(-3), playlist_id: "pl-1" },
  ] });
  const r = await revokeBlendInvite(mk(db), { inviterId: "A", targetId: "B" });
  check("thu hồi: xoá đúng lời mời đang chờ A→B", r.ok === true && r.removed === 1 && !db.blends.some((b) => b.id === "p1"), J(r));
  check("thu hồi không đụng lời mời khác (A→C, B→A) hay blend đã nhận", ["p2", "p3", "d1"].every((id) => db.blends.some((b) => b.id === id)));
  const again = await revokeBlendInvite(mk(db), { inviterId: "A", targetId: "B" });
  check("thu hồi lần hai: không còn gì để xoá → ok, removed 0", again.ok === true && again.removed === 0);
  const acc = await revokeBlendInvite(mk(db), { inviterId: "A", targetId: "H" });
  check("blend đã nhận KHÔNG thu hồi được (chỉ pending)", acc.ok === true && acc.removed === 0 && db.blends.some((b) => b.id === "d1"));
  const notMine = await revokeBlendInvite(mk(db), { inviterId: "C", targetId: "A" });
  check("người không phải người mời không xoá được lời mời của người khác", notMine.ok === true && notMine.removed === 0 && db.blends.some((b) => b.id === "p3"));
  const rein = await createBlendInvite(mk(db), { inviterId: "A", targetId: "B", now: NOW });
  check("sau khi thu hồi có thể mời lại, ra MÃ MỚI (link cũ chết)", "code" in rein && rein.code !== "c-ab" && rein.reused === false, J(rein));
  console.error = () => {};
  const bad = await revokeBlendInvite(mk(world(), { fail: { blends: { delete: "db down" } } }), { inviterId: "A", targetId: "B" });
  console.error = quiet;
  check("DB lỗi → failed, không ném", bad.ok !== true && bad.code === "failed", J(bad));
}

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
