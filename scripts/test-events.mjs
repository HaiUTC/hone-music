// Thống kê lượt nghe + lượt mở link chia sẻ (record_play, record_share_visit, stats_*, RLS, admin_audit) — Supabase thật. Tự dọn.
// Cần migration 0010_events.sql. Chạy (foreground, có timeout): node --env-file=.env.local scripts/test-events.mjs
// Sau khi chạy: node --env-file=.env.local scripts/clean-test-data.mjs --fail-if-found
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-evt-9!x";
const t0 = Date.now();
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const uid = () => crypto.randomUUID();
const j = (x) => JSON.stringify(x);

const users = [], tracks = [], playlists = [];
let artist = null;
try {
  const probe = await svc.from("play_events").select("id").limit(1);
  if (probe.error) { console.log("Chưa chạy migration 0010_events.sql:", probe.error.message); process.exit(2); }

  const mk = async (l) => {
    const u = (await svc.auth.admin.createUser({ email: `evt-${l}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
    users.push(u.id);
    const c = createClient(url, anon, { auth: { persistSession: false } });
    const { error } = await c.auth.signInWithPassword({ email: u.email, password: pw });
    if (error) throw error;
    return { id: u.id, c };
  };
  const [A, B, E, D, R, ADM] = [await mk("a"), await mk("b"), await mk("e"), await mk("d"), await mk("r"), await mk("adm")];
  await svc.from("profiles").update({ role: "admin" }).eq("id", ADM.id);

  artist = (await svc.from("artists").insert({ name: `Evt artist ${tag}` }).select("id").single()).data.id;
  const mkTrack = async (title, duration) => {
    const { data, error } = await svc.from("tracks").insert({ title: `${title} ${tag}`, artist_id: artist, audio_key: "x/evt.mp3", duration, source: "manual", is_public: true }).select("id").single();
    if (error) throw error;
    tracks.push(data.id);
    return data.id;
  };
  const T1 = await mkTrack("T1", 200), T2 = await mkTrack("T2", 30), T3 = await mkTrack("T3", 200), T4 = await mkTrack("T4", 30), T5 = await mkTrack("T5", 200), T6 = await mkTrack("T6", 0), T7 = await mkTrack("T7", 200);
  // bài Suno private của A: B không đọc được
  const SUNO = (await svc.from("tracks").insert({ title: `Evt suno ${tag}`, owner_id: A.id, audio_key: "x/evt.mp3", duration: 100, source: "suno" }).select("id").single()).data.id;
  tracks.push(SUNO);
  const mkPlaylist = async (name, isPublic) => {
    const { data, error } = await svc.from("playlists").insert({ owner_id: A.id, name: `${name} ${tag}`, is_public: isPublic }).select("id").single();
    if (error) throw error;
    playlists.push(data.id);
    return data.id;
  };
  const PRIV = await mkPlaylist("Evt private", false), PUB = await mkPlaylist("Evt public", true);

  const rec = (u, track, sess, ms, done = false, st = null, sid = null) => u.c.rpc("record_play", { p_track: track, p_session: sess, p_played_ms: ms, p_completed: done, p_source_type: st, p_source_id: sid });
  const row = async (sess) => (await svc.from("play_events").select("*").eq("session_id", sess).maybeSingle()).data;
  const share = (u, type, id, sharer) => u.c.rpc("record_share_visit", { p_type: type, p_id: id, p_sharer: sharer });

  // ════════ record_play ════════
  const s1 = uid(), s2 = uid(), s3 = uid(), s4 = uid(), s5 = uid();
  let r = await rec(A, T1, s1, 59900);
  let e = await row(s1);
  check("59.9s → ghi nhưng KHÔNG tính lượt (counted=false)", r.data === true && e?.counted === false && e.played_ms === 59900, j({ r, e }));
  r = await rec(A, T3, s2, 60000); e = await row(s2);
  check("60s → tính lượt (counted=true)", r.data === true && e?.counted === true, j({ r, e }));
  r = await rec(A, T2, s3, 30000, true); e = await row(s3);
  check("bài 30s nghe hết (completed) → tính lượt dù < 60s", r.data === true && e?.counted === true && e.completed === true, j({ r, e }));
  r = await rec(A, T4, s4, 200000); e = await row(s4);
  check("clamp theo duration: bài 30s, gửi 200s → lưu 35000 (30s + 5s), không đủ 60s nên không tính", e?.played_ms === 35000 && e.counted === false, j(e));
  r = await rec(A, T5, s5, 14400000); e = await row(s5);
  check("clamp: bài 200s, gửi 4 giờ → lưu 205000, tính lượt", e?.played_ms === 205000 && e.counted === true, j(e));
  const s6 = uid();
  r = await rec(A, T6, s6, 70000, false, "playlist", PUB); e = await row(s6);
  check("bài chưa có duration (0): không clamp theo bài, 70s → tính lượt; nguồn playlist giữ id", e?.played_ms === 70000 && e.counted === true && e.source_type === "playlist" && e.source_id === PUB, j(e));

  r = await rec(A, T1, s1, 59900);
  check("gửi lại cùng session_id → false, không nhân đôi", r.data === false && (await svc.from("play_events").select("id").eq("session_id", s1)).data.length === 1, j(r));
  const s7 = uid();
  r = await rec(A, T3, s7, 61000); e = await row(s7);
  check("(user, bài) đã có lượt tính trong 60s → phiên mới vẫn lưu nhưng counted=false", r.data === true && e?.counted === false, j({ r, e }));
  check("T3 chỉ có đúng 1 lượt tính của A", (await svc.from("play_events").select("id").eq("track_id", T3).eq("counted", true)).data.length === 1);
  r = await rec(A, T1, uid(), 1999);
  check("phiên 1.999s → bỏ (false)", r.data === false, j(r));
  const s9 = uid();
  r = await rec(A, T1, s9, 2000); e = await row(s9);
  check("phiên đúng 2s → ghi làm tín hiệu skip (counted=false)", r.data === true && e?.counted === false && e.played_ms === 2000, j({ r, e }));
  const sw = uid();
  await rec(A, T4, sw, 5000, false, "weird", PUB);
  e = await row(sw);
  check("source_type lạ → 'other', source_id bị bỏ", e?.source_type === "other" && e.source_id === null, j(e));
  const ss = uid();
  await rec(A, T4, ss, 5000, false, "search", PUB);
  e = await row(ss);
  check("source search kèm id → source_id = null (chỉ playlist / artist giữ id)", e?.source_type === "search" && e.source_id === null, j(e));
  const sn = uid();
  await rec(A, T4, sn, 5000);
  check("source null → 'other'", (await row(sn))?.source_type === "other");

  r = await rec(A, uid(), uid(), 70000);
  check("bài không tồn tại → false", r.data === false && !r.error, j(r));
  r = await rec(B, SUNO, uid(), 70000);
  check("bài Suno private của người khác (không đọc được) → false, không ghi", r.data === false && (await svc.from("play_events").select("id").eq("track_id", SUNO)).data.length === 0, j(r));
  r = await rec(A, SUNO, uid(), 70000);
  check("chủ bài Suno ghi được lượt nghe bài của mình", r.data === true, j(r));
  const guest = createClient(url, anon, { auth: { persistSession: false } });
  r = await guest.rpc("record_play", { p_track: T1, p_session: uid(), p_played_ms: 70000, p_completed: false, p_source_type: "other", p_source_id: null });
  check("chưa đăng nhập (anon) gọi record_play → lỗi", !!r.error);

  // người khác + RLS
  const sB = uid();
  r = await rec(B, T1, sB, 65000);
  check("B nghe T1 65s → tính lượt (khác người nên không dính giới hạn của A)", r.data === true && (await row(sB))?.counted === true, j(r));
  const ownA = (await A.c.from("play_events").select("user_id")).data, ownB = (await B.c.from("play_events").select("user_id")).data;
  check("user chỉ đọc được sự kiện của mình", ownA.length > 0 && ownA.every((x) => x.user_id === A.id) && ownB.length === 1 && ownB[0].user_id === B.id, `${ownA.length}/${ownB.length}`);
  const ins = await A.c.from("play_events").insert({ user_id: A.id, track_id: T1, session_id: uid(), played_ms: 99999, counted: true });
  check("user không INSERT thẳng được vào play_events", !!ins.error);
  const before = (await svc.from("play_events").select("played_ms,counted").eq("session_id", s1).single()).data;
  await A.c.from("play_events").update({ played_ms: 1, counted: true }).eq("session_id", s1);
  await A.c.from("play_events").delete().eq("session_id", s1);
  const after = (await svc.from("play_events").select("played_ms,counted").eq("session_id", s1).maybeSingle()).data;
  check("user không UPDATE / DELETE được sự kiện của chính mình", after && after.played_ms === before.played_ms && after.counted === before.counted, j(after));
  const insAudit = await A.c.from("admin_audit").insert({ admin_id: A.id, action: "x" });
  check("user không ghi thẳng được admin_audit", !!insAudit.error);
  check("user thường không đọc được admin_audit", ((await A.c.from("admin_audit").select("id")).data ?? []).length === 0);

  // giới hạn 60 sự kiện / phút (nạp sẵn 59 dòng bằng service role; bài T1 → counted=false nên không đổi số liệu lượt)
  await svc.from("play_events").insert(Array.from({ length: 59 }, () => ({ user_id: R.id, track_id: T1, session_id: uid(), played_ms: 3000, counted: false })));
  r = await rec(R, T1, uid(), 5000);
  check("giới hạn 60/phút: sự kiện thứ 60 vẫn được ghi", r.data === true, j(r));
  r = await rec(R, T1, uid(), 5000);
  check("giới hạn 60/phút: sự kiện thứ 61 → false", r.data === false, j(r));
  check("… không có dòng thứ 61", (await svc.from("play_events").select("id").eq("user_id", R.id)).data.length === 60);

  // D nghe T7 (sẽ bị xoá ở phần sau)
  r = await rec(D, T7, uid(), 61000);
  check("D nghe T7 61s → tính lượt", r.data === true);

  // ════════ record_share_visit ════════
  r = await share(B, "track", T1, A.id);
  check("B (đã đăng nhập) mở link bài của A → tính 1 lượt", r.data === true, j(r));
  r = await share(B, "track", T1, A.id);
  check("B mở lại trong 24h → không tính", r.data === false, j(r));
  r = await share(E, "track", T1, A.id);
  check("người khác (E) mở cùng link → tính (2 người = 2 lượt)", r.data === true);
  check("T1 có đúng 2 lượt mở link (B, E), sharer = A", (await svc.from("share_events").select("visitor_id,sharer_id").eq("entity_id", T1)).data.filter((x) => x.sharer_id === A.id).length === 2);
  r = await share(A, "track", T1, A.id);
  check("tự mở link của chính mình → không tính", r.data === false && (await svc.from("share_events").select("id").eq("visitor_id", A.id)).data.length === 0, j(r));
  r = await share(B, "track", T2, null);
  check("không có ref (sharer null) → không tính", r.data === false);
  for (const t of ["track", "artist", "playlist"]) {
    r = await share(B, t, uid(), A.id);
    check(`${t} không tồn tại → không tính`, r.data === false && !r.error, j(r));
  }
  r = await share(B, "user", T2, A.id);
  check("loại thực thể lạ → không tính", r.data === false);
  r = await share(B, "track", SUNO, A.id);
  check("bài Suno private (B không đọc được) → không tính", r.data === false);
  r = await share(B, "playlist", PRIV, A.id);
  check("playlist private của A (B không đọc được) → không tính", r.data === false);
  r = await share(B, "playlist", PUB, A.id);
  check("playlist public → tính", r.data === true, j(r));
  r = await share(B, "artist", artist, A.id);
  check("nghệ sĩ → tính", r.data === true, j(r));
  const ghost = uid();
  r = await share(E, "artist", artist, ghost);
  e = (await svc.from("share_events").select("visitor_id,sharer_id").eq("entity_id", artist).eq("visitor_id", E.id)).data[0];
  check("sharer không tồn tại → vẫn tính nhưng sharer_id = NULL", r.data === true && e && e.sharer_id === null, j({ r, e }));
  r = await guest.rpc("record_share_visit", { p_type: "track", p_id: T1, p_sharer: A.id });
  check("anon gọi record_share_visit → lỗi", !!r.error);
  const sB2 = (await B.c.from("share_events").select("visitor_id")).data, sA2 = (await A.c.from("share_events").select("id")).data;
  check("visitor chỉ đọc được lượt của mình; người chia sẻ KHÔNG thấy ai đã mở link của mình", sB2.length === 3 && sB2.every((x) => x.visitor_id === B.id) && sA2.length === 0, `${sB2.length}/${sA2.length}`);
  const insS = await B.c.from("share_events").insert({ visitor_id: B.id, sharer_id: A.id, entity_type: "track", entity_id: T2 });
  check("user không INSERT thẳng được vào share_events", !!insS.error);

  // giới hạn 60 lượt / giờ
  await svc.from("share_events").insert(Array.from({ length: 59 }, () => ({ visitor_id: R.id, sharer_id: A.id, entity_type: "track", entity_id: uid() })));
  r = await share(R, "artist", artist, A.id);
  check("giới hạn 60/giờ: lượt thứ 60 vẫn tính", r.data === true, j(r));
  r = await share(R, "playlist", PUB, A.id);
  check("giới hạn 60/giờ: lượt thứ 61 → không tính", r.data === false, j(r));

  // ════════ stats_* ════════
  const from = new Date(t0 - 10 * 60_000).toISOString(), to = () => new Date(Date.now() + 10 * 60_000).toISOString();
  const asNonAdmin = async (name, args) => { const x = await A.c.rpc(name, args); return !!x.error && /admins only/.test(x.error.message); };
  check("user thường gọi stats_overview → lỗi 'admins only'", await asNonAdmin("stats_overview", { p_from: from, p_to: to() }));
  check("user thường gọi stats_top → lỗi", await asNonAdmin("stats_top", { p_entity: "track", p_from: from, p_to: to(), p_limit: 5 }));
  check("user thường gọi stats_series → lỗi", await asNonAdmin("stats_series", { p_entity: "track", p_id: T1, p_from: from, p_to: to(), p_bucket: "day" }));
  const auditBefore = (await svc.from("admin_audit").select("id", { count: "exact", head: true }).eq("target_user", A.id)).count;
  check("user thường gọi stats_user_listening → lỗi", await asNonAdmin("stats_user_listening", { p_user: A.id, p_from: from, p_to: to(), p_limit: 10 }));
  check("… và KHÔNG ghi admin_audit", (await svc.from("admin_audit").select("id", { count: "exact", head: true }).eq("target_user", A.id)).count === auditBefore);
  check("anon gọi stats_overview → lỗi", !!(await guest.rpc("stats_overview", { p_from: from, p_to: to() })).error);

  const W = { p_from: from, p_to: to() };
  const ov = (await ADM.c.rpc("stats_overview", W)).data?.[0];
  const cnt = async (q) => (await q).count;
  const exp = {
    plays: await cnt(svc.from("play_events").select("id", { count: "exact", head: true }).gte("created_at", W.p_from).lt("created_at", W.p_to).eq("counted", true)),
    completions: await cnt(svc.from("play_events").select("id", { count: "exact", head: true }).gte("created_at", W.p_from).lt("created_at", W.p_to).eq("completed", true)),
    skips: await cnt(svc.from("play_events").select("id", { count: "exact", head: true }).gte("created_at", W.p_from).lt("created_at", W.p_to).eq("counted", false).eq("completed", false)),
    shares: await cnt(svc.from("share_events").select("id", { count: "exact", head: true }).gte("created_at", W.p_from).lt("created_at", W.p_to)),
  };
  check("admin: stats_overview khớp đếm trực tiếp (plays / completions / skips / shares)", ov && Number(ov.plays) === exp.plays && Number(ov.completions) === exp.completions && Number(ov.skips) === exp.skips && Number(ov.shares) === exp.shares, j({ ov, exp }));
  check("stats_overview.listeners ≥ 3 (A, B, D đều có lượt tính)", ov && Number(ov.listeners) >= 3, j(ov));

  const top = async (entity, lim = 100) => (await ADM.c.rpc("stats_top", { p_entity: entity, ...W, p_limit: lim })).data ?? [];
  const tt = Object.fromEntries((await top("track")).map((x) => [x.id, x]));
  const p = (id) => [Number(tt[id]?.plays ?? -1), Number(tt[id]?.listeners ?? -1), Number(tt[id]?.shares ?? -1)].join();
  check("stats_top(track): T3 = 1 lượt / 1 người / 0 chia sẻ", p(T3) === "1,1,0", p(T3));
  check("stats_top(track): T1 = 1 lượt (B) / 1 người / 2 lượt mở link", p(T1) === "1,1,2", p(T1));
  check("stats_top(track): T4 (chỉ có skip) không có lượt tính", p(T4) === "0,0,0" || tt[T4] === undefined, p(T4));
  check("stats_top(track): T5 = 1, T6 = 1, T2 = 1", p(T5) === "1,1,0" && p(T6) === "1,1,0" && p(T2) === "1,1,0");
  const ta = (await top("artist")).find((x) => x.id === artist);
  const artistCounted = (await svc.from("play_events").select("id").in("track_id", tracks.filter((t) => t !== SUNO)).eq("counted", true)).data.length; // bài Suno không thuộc nghệ sĩ
  check("stats_top(artist): số lượt = tổng lượt tính của các bài của nghệ sĩ; 3 lượt mở link nghệ sĩ (B, E, R)", ta && Number(ta.plays) === artistCounted && Number(ta.shares) === 3, j({ ta, artistCounted }));
  const tp = (await top("playlist")).find((x) => x.id === PUB);
  check("stats_top(playlist): theo nguồn phát — PUB = 1 lượt; 1 lượt mở link (B; lượt của R bị giới hạn)", tp && Number(tp.plays) === 1 && Number(tp.shares) === 1, j(tp));
  check("stats_top: p_limit được cắt theo yêu cầu", (await top("track", 2)).length <= 2);
  check("stats_top: entity lạ → lỗi", !!(await ADM.c.rpc("stats_top", { p_entity: "user", ...W, p_limit: 5 })).error);

  const series = async (entity, id, bucket = "day", f = new Date(Date.now() - 3 * 86400000).toISOString()) => (await ADM.c.rpc("stats_series", { p_entity: entity, p_id: id, p_from: f, p_to: to(), p_bucket: bucket })).data ?? [];
  const sum = (rows, k) => rows.reduce((n, x) => n + Number(x[k]), 0);
  let sr = await series("track", T3);
  check("stats_series(track T3, ngày): tổng 1 lượt, có bucket trống = 0 (điền bằng generate_series)", sum(sr, "plays") === 1 && sr.length >= 4 && sr.filter((x) => Number(x.plays) === 0).length >= 3, `${sr.length} bucket`);
  sr = await series("track", T1);
  check("stats_series(track T1): 1 lượt, 2 lượt mở link", sum(sr, "plays") === 1 && sum(sr, "shares") === 2);
  sr = await series("artist", artist);
  check("stats_series(artist): tổng lượt = tổng lượt tính các bài của nghệ sĩ", sum(sr, "plays") === artistCounted, `${sum(sr, "plays")} vs ${artistCounted}`);
  sr = await series("playlist", PUB);
  check("stats_series(playlist PUB): 1 lượt, 1 lượt mở link", sum(sr, "plays") === 1 && sum(sr, "shares") === 1);
  sr = await series("track", T1, "week", new Date(Date.now() - 20 * 86400000).toISOString());
  check("stats_series theo tuần: ≥ 3 bucket cách nhau 7 ngày, tổng đúng", sr.length >= 3 && sum(sr, "plays") === 1 && Date.parse(sr[1].bucket) - Date.parse(sr[0].bucket) === 7 * 86400000);
  sr = await series("all", null);
  check("stats_series('all'): tổng lượt ≥ 6 (toàn hệ thống)", sum(sr, "plays") >= 6);
  check("stats_series: bucket sai / entity sai / thiếu id → lỗi", !!(await ADM.c.rpc("stats_series", { p_entity: "track", p_id: T1, p_from: from, p_to: to(), p_bucket: "month" })).error
    && !!(await ADM.c.rpc("stats_series", { p_entity: "user", p_id: T1, p_from: from, p_to: to(), p_bucket: "day" })).error
    && !!(await ADM.c.rpc("stats_series", { p_entity: "track", p_id: null, p_from: from, p_to: to(), p_bucket: "day" })).error);
  const tooLong = await ADM.c.rpc("stats_overview", { p_from: new Date(Date.now() - 401 * 86400000).toISOString(), p_to: to() });
  check("khoảng > 400 ngày → lỗi", !!tooLong.error && /range/.test(tooLong.error.message), j(tooLong.error));
  check("khoảng to ≤ from → lỗi", !!(await ADM.c.rpc("stats_overview", { p_from: to(), p_to: from })).error);
  check("khoảng đúng 400 ngày → được", !(await ADM.c.rpc("stats_overview", { p_from: new Date(Date.now() - 400 * 86400000 + 60000).toISOString(), p_to: new Date().toISOString() })).error);

  // admin xem từng người + admin_audit
  const aCount = (await svc.from("play_events").select("id").eq("user_id", A.id)).data.length;
  const ul = await ADM.c.rpc("stats_user_listening", { p_user: A.id, p_from: from, p_to: to(), p_limit: 100 });
  const rows = ul.data ?? [];
  check("stats_user_listening: trả đúng lịch sử của A (đủ số dòng, mới nhất trước, đúng người)", rows.length === aCount && rows.every((x) => Number(x.total) === aCount) && rows.every((x, i) => i === 0 || Date.parse(rows[i - 1].played_at) >= Date.parse(x.played_at)) && rows.some((x) => x.track_id === T3 && x.counted === true), j({ aCount, n: rows.length, err: ul.error }));
  check("… có tên bài và nguồn", rows.some((x) => x.track_title === `T3 ${tag}`) && rows.some((x) => x.source_type === "playlist" && x.source_id === PUB));
  const a1 = (await svc.from("admin_audit").select("id,action").eq("admin_id", ADM.id).eq("target_user", A.id)).data;
  check("… và ghi đúng 1 dòng admin_audit (admin, hành động, người bị xem)", a1.length === 1 && a1[0].action === "view_user_listening", j(a1));
  const lim = await ADM.c.rpc("stats_user_listening", { p_user: A.id, p_from: from, p_to: to(), p_limit: 3 });
  check("p_limit cắt số dòng nhưng total vẫn là tổng; lần gọi thứ 2 ghi thêm 1 dòng audit", (lim.data ?? []).length === 3 && Number(lim.data[0].total) === aCount && (await svc.from("admin_audit").select("id").eq("admin_id", ADM.id).eq("target_user", A.id)).data.length === 2);
  const bRows = (await ADM.c.rpc("stats_user_listening", { p_user: B.id, p_from: from, p_to: to(), p_limit: 100 })).data ?? [];
  check("lịch sử của B chỉ có sự kiện của B (không lẫn A)", bRows.length >= 1 && bRows.every((x) => x.track_id === T1));
  check("admin đọc được audit; user thường thì không", ((await ADM.c.from("admin_audit").select("id").eq("target_user", A.id)).data ?? []).length === 2 && ((await A.c.from("admin_audit").select("id")).data ?? []).length === 0);
  check("admin đọc được sự kiện của mọi người (RLS select)", (await ADM.c.from("play_events").select("id").eq("user_id", A.id)).data.length === aCount);

  // ════════ xoá tài khoản → ẩn danh, giữ số tổng ════════
  const cD = Number((await top("track")).find((x) => x.id === T7)?.plays);
  const sh0 = await svc.from("share_events").select("id", { count: "exact", head: true }).eq("entity_id", artist);
  const delD = await svc.auth.admin.deleteUser(D.id), delE = await svc.auth.admin.deleteUser(E.id);
  users.splice(users.indexOf(D.id), 1); users.splice(users.indexOf(E.id), 1); // đã xoá, khỏi xoá lại ở finally
  check("xoá user thành công", !delD.error && !delE.error, j([delD.error, delE.error]));
  const ev7 = (await svc.from("play_events").select("user_id").eq("track_id", T7)).data;
  check("xoá D: sự kiện còn nguyên nhưng user_id = NULL", ev7.length === 1 && ev7[0].user_id === null, j(ev7));
  const cD2 = (await top("track")).find((x) => x.id === T7);
  check("số tổng giữ nguyên sau khi xoá D (lượt = 1), danh tính mất (listeners = 0)", cD === 1 && Number(cD2?.plays) === 1 && Number(cD2?.listeners) === 0, j({ cD, cD2 }));
  const shE = (await svc.from("share_events").select("visitor_id").eq("entity_id", artist)).data;
  check("xoá E: lượt mở link còn nguyên, visitor_id = NULL", shE.length === sh0.count && shE.some((x) => x.visitor_id === null));
  check("stats_overview vẫn khớp sau khi xoá", Number((await ADM.c.rpc("stats_overview", { p_from: from, p_to: to() })).data?.[0]?.plays) >= exp.plays);
} catch (err) {
  fails++;
  console.error("ERROR", err);
} finally {
  // dọn: bảng con trước, bảng cha sau (FK). KHÔNG nuốt lỗi xoá — lỗi nào cũng tính FAIL.
  const del = async (what, q) => { const { error } = await q; if (error) { fails++; console.error(`CLEANUP ERROR (${what}):`, error.message); } };
  const entityIds = [...tracks, ...playlists, ...(artist ? [artist] : [])];
  if (users.length) {
    await del("admin_audit", svc.from("admin_audit").delete().in("admin_id", users));
    await del("admin_audit (target)", svc.from("admin_audit").delete().in("target_user", users));
    await del("share_events (visitor)", svc.from("share_events").delete().in("visitor_id", users));
    await del("share_events (sharer)", svc.from("share_events").delete().in("sharer_id", users));
    await del("play_events (user)", svc.from("play_events").delete().in("user_id", users));
  }
  if (entityIds.length) await del("share_events (entity)", svc.from("share_events").delete().in("entity_id", entityIds)); // không có FK → phải xoá tay (gồm dòng đã ẩn danh)
  if (tracks.length) await del("play_events (track)", svc.from("play_events").delete().in("track_id", tracks));
  if (playlists.length) await del("playlists", svc.from("playlists").delete().in("id", playlists));
  if (tracks.length) await del("tracks", svc.from("tracks").delete().in("id", tracks));
  if (artist) await del("artist", svc.from("artists").delete().eq("id", artist));
  for (const id of users) { const { error } = await svc.auth.admin.deleteUser(id); if (error) { fails++; console.error("CLEANUP ERROR (user):", error.message); } }
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
