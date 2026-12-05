// Plan 7 trên Supabase THẬT: admin đọc gói / gia đình, các hàm admin_* (gỡ thành viên, đặt lại / thu hồi link, nhật ký), user_wrapped (chỉ dữ liệu của người gọi).
// Cần migration 0016_analytics_admin_wrapped.sql (+ 0008, 0009b, 0010, 0012). Chạy: node --env-file=.env.local scripts/test-analytics-admin-wrapped.mjs
// Dữ liệu tạm có ${tag} (Date.now()) + user @example.com. Dọn trong finally: nhật ký → bài (sự kiện nghe + tag AI xoá theo) → playlist → nghệ sĩ → user (gói / gia đình xoá theo).
// Chạy xong: node --env-file=.env.local scripts/clean-test-data.mjs --fail-if-found
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-analytics-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);

const ids = { users: [], artists: [], tracks: [], playlists: [] };
const must = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };
const mkUser = async (label) => {
  const u = (await svc.auth.admin.createUser({ email: `an-${label}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
  ids.users.push(u.id);
  await must(svc.from("profiles").update({ display_name: `An ${label} ${tag}` }).eq("id", u.id));
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email: u.email, password: pw });
  if (error) throw error;
  return { id: u.id, c };
};
const FUTURE = new Date(Date.now() + 30 * 86_400_000).toISOString();
const audit = async (adminId, action) => must(svc.from("admin_audit").select("*").eq("admin_id", adminId).eq("action", action).order("created_at"));
const FROM = "2026-12-01T00:00:00Z", TO = "2026-12-06T00:00:00Z";

try {
  const probe = await svc.from("admin_audit").select("detail").limit(1); // cột `detail` do 0016 thêm; KHÔNG dùng head:true (HEAD không báo lỗi khi thiếu)
  if (probe.error) { console.log("Chưa chạy migration 0016_analytics_admin_wrapped.sql:", probe.error.message); process.exit(2); }

  const [ADM, FREE, PREM, OWN, M1, M2, OTHER] = [await mkUser("adm"), await mkUser("free"), await mkUser("prem"), await mkUser("own"), await mkUser("m1"), await mkUser("m2"), await mkUser("other")];
  await must(svc.from("profiles").update({ role: "admin" }).eq("id", ADM.id));
  await must(svc.from("subscriptions").insert([
    { user_id: PREM.id, plan: "individual", interval: "month", status: "active", current_period_end: FUTURE },
    { user_id: OWN.id, plan: "family", interval: "year", status: "active", current_period_end: FUTURE },
  ]));
  await must(svc.from("family_members").insert([{ member_id: M1.id, owner_id: OWN.id }, { member_id: M2.id, owner_id: OWN.id }]));

  // ═══ A. Chính sách đọc
  const aSubs = (await must(ADM.c.from("subscriptions").select("user_id"))).map((r) => r.user_id);
  check("admin đọc được gói của người khác (PREM, OWN)", aSubs.includes(PREM.id) && aSubs.includes(OWN.id), J(aSubs));
  const pSubs = (await must(PREM.c.from("subscriptions").select("user_id"))).map((r) => r.user_id);
  check("user thường chỉ thấy gói CỦA MÌNH", J(pSubs) === J([PREM.id]), J(pSubs));
  check("admin đọc được family_members; user thường (không liên quan) không thấy", (await must(ADM.c.from("family_members").select("member_id"))).length >= 2 && (await must(FREE.c.from("family_members").select("member_id"))).length === 0);
  // chèn nhiều dòng: PostgREST điền null (không phải mặc định) cho khoá thiếu → mọi dòng phải đủ cột
  const inv = await svc.from("family_invites").insert([
    { owner_id: OWN.id, expires_at: FUTURE, used_by: null }, { owner_id: OWN.id, expires_at: FUTURE, used_by: null },
    { owner_id: OWN.id, expires_at: "2020-01-01T00:00:00Z", used_by: null }, { owner_id: OWN.id, expires_at: FUTURE, used_by: M2.id },
  ]);
  check("(chuẩn bị) tạo 4 link mời: 2 còn hạn, 1 hết hạn, 1 đã dùng", !inv.error, inv.error?.message);
  check("admin KHÔNG đọc được bảng family_invites (mã mời không lộ cho admin)", (await must(ADM.c.from("family_invites").select("code"))).length === 0);

  // ═══ B. Chỉ admin gọi được các hàm admin_*
  const fakePid = "00000000-0000-4000-8000-000000000000";
  const calls = {
    admin_remove_playlist_member: { pid: fakePid, uid: FREE.id }, admin_reset_playlist_invite: { pid: fakePid },
    admin_remove_family_member: { member: M1.id }, admin_revoke_family_invites: { fam_owner: OWN.id }, admin_family_invite_counts: {},
  };
  for (const [fn, args] of Object.entries(calls)) {
    const r = await FREE.c.rpc(fn, args);
    check(`${fn}: user thường bị từ chối ('admins only')`, !!r.error && /admins only/.test(r.error.message), J(r.error));
  }
  check("gia đình của OWN còn nguyên sau các lần thử của user thường", (await must(svc.from("family_members").select("member_id").eq("owner_id", OWN.id))).length === 2 && (await must(svc.from("family_invites").select("code").eq("owner_id", OWN.id))).length === 4);

  // ═══ C. Playlist: gỡ thành viên
  const artist = (await must(svc.from("artists").insert({ name: `An Artist ${tag}` }).select("id").single())).id; ids.artists.push(artist);
  const pl = (await must(svc.from("playlists").insert({ owner_id: OWN.id, name: `An Playlist ${tag}`, is_public: false }).select("id").single())).id; ids.playlists.push(pl);
  await must(svc.from("playlist_members").insert([{ playlist_id: pl, user_id: PREM.id, joined_at: "2020-01-01T00:00:00Z" }, { playlist_id: pl, user_id: FREE.id, joined_at: "2021-01-01T00:00:00Z" }]));
  const members = async () => (await must(svc.from("playlist_members").select("user_id").eq("playlist_id", pl))).map((r) => r.user_id).sort();
  const owner = async () => (await must(svc.from("playlists").select("owner_id").eq("id", pl).single())).owner_id;
  check("(chuẩn bị) playlist có 3 thành viên: chủ + PREM + FREE", (await members()).length === 3 && (await owner()) === OWN.id);

  let r = await ADM.c.rpc("admin_remove_playlist_member", { pid: pl, uid: FREE.id });
  check("admin gỡ FREE khỏi playlist", !r.error && !(await members()).includes(FREE.id) && (await members()).length === 2, J(r.error));
  const a1 = await audit(ADM.id, "remove_playlist_member");
  check("nhật ký: 1 dòng — người bị gỡ + id playlist", a1.length === 1 && a1[0].target_user === FREE.id && a1[0].detail === pl, J(a1));
  r = await ADM.c.rpc("admin_remove_playlist_member", { pid: pl, uid: FREE.id });
  check("gỡ người không còn là thành viên → not_a_member (không ghi nhật ký thêm)", /not_a_member/.test(r.error?.message ?? "") && (await audit(ADM.id, "remove_playlist_member")).length === 1);
  r = await ADM.c.rpc("admin_remove_playlist_member", { pid: fakePid, uid: FREE.id });
  check("playlist không tồn tại → playlist_not_found", /playlist_not_found/.test(r.error?.message ?? ""));
  r = await ADM.c.rpc("admin_remove_playlist_member", { pid: pl, uid: OWN.id });
  check("gỡ CHỦ: quyền chủ chuyển cho người vào sớm nhất (PREM)", !r.error && (await owner()) === PREM.id && J(await members()) === J([PREM.id]), J([r.error, await owner(), await members()]));
  r = await ADM.c.rpc("admin_remove_playlist_member", { pid: pl, uid: PREM.id });
  check("chỉ còn 1 thành viên → last_member, playlist không bị bỏ trống", /last_member/.test(r.error?.message ?? "") && (await members()).length === 1 && (await owner()) === PREM.id);

  // ═══ D. Playlist: đặt lại link mời
  const code = async () => (await must(svc.from("playlist_invites").select("code").eq("playlist_id", pl).single())).code;
  const oldCode = await code();
  r = await ADM.c.rpc("admin_reset_playlist_invite", { pid: pl });
  const newCode = await code();
  check("đặt lại link: mã đổi; hàm KHÔNG trả mã cho admin", !r.error && oldCode !== newCode && r.data === null, J([r.error, r.data]));
  const joinOld = await OTHER.c.rpc("join_playlist", { invite: oldCode });
  check("link CŨ chết ngay (join_playlist báo lỗi), không vào được playlist", !!joinOld.error && !(await members()).includes(OTHER.id), J(joinOld.error));
  const joinNew = await OTHER.c.rpc("join_playlist", { invite: newCode });
  check("link MỚI dùng được", !joinNew.error && (await members()).includes(OTHER.id), J(joinNew.error));
  check("nhật ký đặt lại link có id playlist", (await audit(ADM.id, "reset_playlist_invite"))[0]?.detail === pl);
  r = await ADM.c.rpc("admin_reset_playlist_invite", { pid: fakePid });
  check("đặt lại link playlist không tồn tại → playlist_not_found", /playlist_not_found/.test(r.error?.message ?? ""));

  // ═══ E. Family
  const counts = await ADM.c.rpc("admin_family_invite_counts");
  const mine = (counts.data ?? []).find((x) => x.owner_id === OWN.id);
  check("số link mời còn hiệu lực = 2 (không tính hết hạn / đã dùng) và KHÔNG có cột mã", !counts.error && mine?.pending === 2 && !Object.keys(mine).includes("code"), J(counts));
  r = await ADM.c.rpc("admin_remove_family_member", { member: M1.id });
  check("admin gỡ M1 khỏi gia đình: trả lại chỗ", !r.error && J((await must(svc.from("family_members").select("member_id").eq("owner_id", OWN.id))).map((x) => x.member_id)) === J([M2.id]), J(r.error));
  const a2 = await audit(ADM.id, "remove_family_member");
  check("nhật ký: người bị gỡ + chủ gia đình", a2.length === 1 && a2[0].target_user === M1.id && a2[0].detail === OWN.id, J(a2));
  r = await ADM.c.rpc("admin_remove_family_member", { member: M1.id });
  check("gỡ lại người đã ra → not_a_member", /not_a_member/.test(r.error?.message ?? ""));
  r = await ADM.c.rpc("admin_revoke_family_invites", { fam_owner: OWN.id });
  const left = await must(svc.from("family_invites").select("used_by,expires_at").eq("owner_id", OWN.id));
  check("thu hồi link: trả 3 (2 còn hạn + 1 hết hạn chưa dùng); link ĐÃ DÙNG được giữ lại", !r.error && r.data === 3 && left.length === 1 && left[0].used_by === M2.id, J([r.error, r.data, left]));
  check("nhật ký thu hồi: chủ gia đình + số link", (await audit(ADM.id, "revoke_family_invites"))[0]?.target_user === OWN.id && (await audit(ADM.id, "revoke_family_invites"))[0]?.detail === "3");
  r = await ADM.c.rpc("admin_revoke_family_invites", { fam_owner: OWN.id });
  check("thu hồi lần nữa: trả 0, không lỗi", !r.error && r.data === 0, J(r));

  // ═══ F. user_wrapped
  const t1 = (await must(svc.from("tracks").insert({ title: `An-T1 ${tag}`, artist_id: artist, audio_key: `x/${tag}.mp3`, source: "manual", is_public: true }).select("id").single())).id; ids.tracks.push(t1);
  const t2 = (await must(svc.from("tracks").insert({ title: `An-T2 ${tag}`, artist_id: artist, audio_key: `x/${tag}.mp3`, source: "manual", is_public: true }).select("id").single())).id; ids.tracks.push(t2);
  await must(svc.from("track_ai_tags").insert({ track_id: t1, moods: ["chill"], source: "admin" }));
  const ev = (user, track, at, ms, counted) => ({ user_id: user, track_id: track, session_id: crypto.randomUUID(), played_ms: ms, completed: false, counted, created_at: at });
  await must(svc.from("play_events").insert([
    ...[0, 1, 2, 3].map((i) => ev(FREE.id, t1, `2026-12-01T03:${10 + i}:00Z`, 120_000, true)),
    ev(FREE.id, t2, "2026-12-02T15:00:00Z", 60_000, true),
    ev(FREE.id, t1, "2026-12-02T16:00:00Z", 5_000, false),
    ev(FREE.id, t1, "2026-11-20T10:00:00Z", 999_000, true),           // ngoài khoảng
    ...Array.from({ length: 10 }, (_, i) => ev(OTHER.id, t2, `2026-12-03T0${i % 9}:00:00Z`, 60_000, true)),
  ]));
  const w = await FREE.c.rpc("user_wrapped", { p_from: FROM, p_to: TO });
  const d = w.data;
  check("Wrapped: tổng phút (mọi lượt trong kỳ) = 9; lượt tính = 5; 2 bài; 1 nghệ sĩ", !w.error && d.minutes === 9 && d.plays === 5 && d.tracks === 2 && d.artists === 1, J(w));
  check("Wrapped: top bài xếp đúng (T1 4 lượt, T2 1 lượt); lượt chưa đủ ngưỡng và lượt ngoài kỳ không tính", J(d.topTracks.map((x) => [x.title, x.plays])) === J([[`An-T1 ${tag}`, 4], [`An-T2 ${tag}`, 1]]), J(d.topTracks));
  check("Wrapped: top nghệ sĩ (5 lượt)", d.topArtists.length === 1 && d.topArtists[0].plays === 5 && d.topArtists[0].name === `An Artist ${tag}`, J(d.topArtists));
  check("Wrapped: giờ UTC (4 lượt lúc 3h, 1 lượt lúc 15h), 24 phần tử", d.hoursUtc.length === 24 && d.hoursUtc[3] === 4 && d.hoursUtc[15] === 1 && d.hoursUtc.reduce((a, b) => a + b, 0) === 5, J(d.hoursUtc));
  check("Wrapped: ngày nghe nhiều nhất = 2026-12-01; mood = chill", d.busiestDay === "2026-12-01" && d.topMood === "chill", J([d.busiestDay, d.topMood]));
  const wo = await OTHER.c.rpc("user_wrapped", { p_from: FROM, p_to: TO });
  check("Wrapped của OTHER chỉ có dữ liệu của OTHER (10 lượt), không lẫn của FREE", wo.data.plays === 10 && wo.data.tracks === 1 && wo.data.topMood === null && wo.data.busiestDay === "2026-12-03", J(wo.data));
  const wa = await ADM.c.rpc("user_wrapped", { p_from: FROM, p_to: TO });
  check("ADMIN (đọc được mọi sự kiện qua RLS) vẫn chỉ nhận dữ liệu của CHÍNH MÌNH: 0 lượt", !wa.error && wa.data.plays === 0 && wa.data.topTracks.length === 0 && wa.data.busiestDay === null && wa.data.topMood === null && wa.data.hoursUtc.length === 24, J(wa));
  const wBig = await FREE.c.rpc("user_wrapped", { p_from: "2025-01-01T00:00:00Z", p_to: "2026-12-06T00:00:00Z" });
  check("khoảng > 400 ngày bị từ chối", /range too large/.test(wBig.error?.message ?? ""), J(wBig.error));
  const wBad = await FREE.c.rpc("user_wrapped", { p_from: TO, p_to: FROM });
  check("khoảng ngược (to ≤ from) bị từ chối", /invalid range/.test(wBad.error?.message ?? ""), J(wBad.error));
  const wAnon = await createClient(url, anon, { auth: { persistSession: false } }).rpc("user_wrapped", { p_from: FROM, p_to: TO });
  check("chưa đăng nhập (anon) không gọi được", !!wAnon.error, J(wAnon));
  const wNone = await M2.c.rpc("user_wrapped", { p_from: FROM, p_to: TO });
  check("người chưa nghe gì: 0 lượt, top rỗng, mood / ngày null — không lỗi", !wNone.error && wNone.data.plays === 0 && wNone.data.minutes === 0 && wNone.data.topTracks.length === 0 && wNone.data.topMood === null, J(wNone));
} catch (e) {
  fails++;
  console.log("FAIL  lỗi không mong đợi:", e instanceof Error ? e.message : e);
} finally {
  // nhật ký (khoá ngoại set null → xoá TRƯỚC user, kẻo thành dòng mồ côi) → bài → playlist → nghệ sĩ → user. Lỗi xoá KHÔNG được nuốt.
  const errs = [];
  const del = async (p) => { const { error } = await p; if (error) errs.push(error.message); };
  if (ids.users.length) await del(svc.from("admin_audit").delete().or(`admin_id.in.(${ids.users.join(",")}),target_user.in.(${ids.users.join(",")})`));
  if (ids.tracks.length) await del(svc.from("tracks").delete().in("id", ids.tracks));
  if (ids.playlists.length) await del(svc.from("playlists").delete().in("id", ids.playlists));
  if (ids.artists.length) await del(svc.from("artists").delete().in("id", ids.artists));
  for (const u of ids.users) { const { error } = await svc.auth.admin.deleteUser(u); if (error) errs.push(error.message); }
  if (errs.length) { fails++; console.log("FAIL  dọn dữ liệu tạm lỗi:", errs.join("; ")); }
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
