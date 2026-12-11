// Migration 0017 trên Supabase THẬT: ảnh bìa ở xem trước lời mời, thống kê theo giờ VN (stats_series, user_wrapped), chủ playlist gỡ thành viên / đặt lại link.
// Cần 0017_debt_cleanup.sql (+ 0002, 0010, 0016). Chạy: node --env-file=.env.local scripts/test-debt-db.mjs
// Dữ liệu tạm có ${tag} (Date.now()) + user @example.com. Dọn trong finally: bài (sự kiện nghe xoá theo) → playlist → nghệ sĩ → user. Lỗi xoá KHÔNG bị nuốt.
// Chạy xong: node --env-file=.env.local scripts/clean-test-data.mjs --fail-if-found
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-debt-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const ids = { users: [], artists: [], tracks: [], playlists: [] };
const must = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };
const mkUser = async (label) => {
  const u = (await svc.auth.admin.createUser({ email: `debt-${label}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
  ids.users.push(u.id);
  await must(svc.from("profiles").update({ display_name: `Debt ${label} ${tag}` }).eq("id", u.id));
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email: u.email, password: pw });
  if (error) throw error;
  return { id: u.id, c };
};
const errIs = (r, re) => !!r.error && re.test(r.error.message);

try {
  // 0017 đã chạy chưa? (hàm mới trả cột cover_key; gọi thử với mã rỗng-hợp-lệ)
  const probe = await svc.rpc("reset_playlist_invite", { pid: "00000000-0000-4000-8000-000000000000" });
  if (probe.error && /Could not find the function|does not exist/i.test(probe.error.message)) { console.log("Chưa chạy migration 0017_debt_cleanup.sql:", probe.error.message); process.exit(2); }

  const [ADM, OWNER, MEMBER, OUT] = [await mkUser("adm"), await mkUser("owner"), await mkUser("member"), await mkUser("out")];
  await must(svc.from("profiles").update({ role: "admin" }).eq("id", ADM.id));

  // ═══ A. Xem trước lời mời có ảnh bìa
  const cover = `covers/debt-${tag}.jpg`;
  const pl = (await must(svc.from("playlists").insert({ owner_id: OWNER.id, name: `Debt PL ${tag}`, is_public: false, cover_key: cover }).select("id").single())).id; ids.playlists.push(pl);
  const code0 = (await must(svc.from("playlist_invites").select("code").eq("playlist_id", pl).single())).code;
  const pv = await OUT.c.rpc("playlist_invite_preview", { invite: code0 });
  check("xem trước lời mời trả cover_key của playlist + tên + tên chủ", !pv.error && pv.data?.[0]?.cover_key === cover && pv.data[0].name === `Debt PL ${tag}` && pv.data[0].owner_name === `Debt owner ${tag}`, J(pv));
  const noCover = (await must(svc.from("playlists").insert({ owner_id: OWNER.id, name: `Debt PL2 ${tag}`, is_public: false }).select("id").single())).id; ids.playlists.push(noCover);
  const c2 = (await must(svc.from("playlist_invites").select("code").eq("playlist_id", noCover).single())).code;
  const pv2 = await OUT.c.rpc("playlist_invite_preview", { invite: c2 });
  check("playlist chưa có ảnh bìa → cover_key null (không lỗi)", !pv2.error && pv2.data?.[0]?.cover_key === null, J(pv2));
  const anonC = createClient(url, anon, { auth: { persistSession: false } });
  check("khách chưa đăng nhập không gọi được xem trước lời mời", !!(await anonC.rpc("playlist_invite_preview", { invite: code0 })).error);

  // ═══ B. Chủ playlist quản lý cộng tác viên
  check("(chuẩn bị) MEMBER vào playlist bằng link mời", !(await MEMBER.c.rpc("join_playlist", { invite: code0 })).error);
  const members = async () => (await must(svc.from("playlist_members").select("user_id").eq("playlist_id", pl))).map((r) => r.user_id);
  check("(chuẩn bị) playlist có chủ + MEMBER", (await members()).length === 2);

  check("người lạ (OUT) không gỡ được ai → not_owner", errIs(await OUT.c.rpc("remove_playlist_member", { pid: pl, uid: MEMBER.id }), /not_owner/));
  check("thành viên thường (MEMBER) không gỡ được chủ → not_owner", errIs(await MEMBER.c.rpc("remove_playlist_member", { pid: pl, uid: OWNER.id }), /not_owner/));
  check("thành viên thường không đặt lại được link → not_owner", errIs(await MEMBER.c.rpc("reset_playlist_invite", { pid: pl }), /not_owner/));
  check("người lạ không đặt lại được link → not_owner", errIs(await OUT.c.rpc("reset_playlist_invite", { pid: pl }), /not_owner/));
  check("chủ không tự gỡ mình → cannot_remove_owner", errIs(await OWNER.c.rpc("remove_playlist_member", { pid: pl, uid: OWNER.id }), /cannot_remove_owner/));
  check("gỡ người không phải thành viên → not_a_member", errIs(await OWNER.c.rpc("remove_playlist_member", { pid: pl, uid: OUT.id }), /not_a_member/));
  check("playlist không tồn tại → playlist_not_found", errIs(await OWNER.c.rpc("remove_playlist_member", { pid: "00000000-0000-4000-8000-000000000000", uid: MEMBER.id }), /playlist_not_found/));
  check("sau các lần bị từ chối, danh sách thành viên và link không đổi", (await members()).length === 2 && (await must(svc.from("playlist_invites").select("code").eq("playlist_id", pl).single())).code === code0);

  const reset = await OWNER.c.rpc("reset_playlist_invite", { pid: pl });
  const code1 = reset.data;
  check("chủ đặt lại link → trả MÃ MỚI khác mã cũ và khớp DB", !reset.error && typeof code1 === "string" && code1 !== code0 && (await must(svc.from("playlist_invites").select("code").eq("playlist_id", pl).single())).code === code1, J(reset));
  check("link cũ chết: xem trước không còn, vào bằng link cũ bị từ chối", (await OUT.c.rpc("playlist_invite_preview", { invite: code0 })).data?.length === 0 && !!(await OUT.c.rpc("join_playlist", { invite: code0 })).error);
  check("link mới dùng được", (await OUT.c.rpc("playlist_invite_preview", { invite: code1 })).data?.length === 1);

  const rm = await OWNER.c.rpc("remove_playlist_member", { pid: pl, uid: MEMBER.id });
  check("chủ gỡ MEMBER → thành công, chỉ còn chủ", !rm.error && J(await members()) === J([OWNER.id]), J(rm.error));
  check("MEMBER sau khi bị gỡ không còn thấy playlist private", (await must(MEMBER.c.from("playlists").select("id").eq("id", pl))).length === 0);
  check("playlist vẫn còn, chủ vẫn là OWNER", (await must(svc.from("playlists").select("owner_id").eq("id", pl).single())).owner_id === OWNER.id);

  // ═══ C. Thống kê theo giờ VN
  const artist = (await must(svc.from("artists").insert({ name: `Debt Artist ${tag}` }).select("id").single())).id; ids.artists.push(artist);
  const t1 = (await must(svc.from("tracks").insert({ title: `Debt-T1 ${tag}`, artist_id: artist, audio_key: `x/${tag}.mp3`, source: "manual", is_public: true }).select("id").single())).id; ids.tracks.push(t1);
  const ev = (at) => ({ user_id: OUT.id, track_id: t1, session_id: crypto.randomUUID(), played_ms: 120_000, completed: false, counted: true, created_at: at });
  await must(svc.from("play_events").insert([
    ev("2026-12-01T16:59:00Z"), // 23:59 ngày 1/12 giờ VN
    ev("2026-12-01T17:01:00Z"), // 00:01 ngày 2/12 giờ VN
    ev("2026-12-01T17:30:00Z"), // 00:30 ngày 2/12 giờ VN
  ]));
  const FROM = "2026-11-30T17:00:00Z", TO = "2026-12-03T17:00:00Z"; // = ngày 1, 2, 3/12 giờ VN
  const s = await ADM.c.rpc("stats_series", { p_entity: "track", p_id: t1, p_from: FROM, p_to: TO, p_bucket: "day" });
  const rows = (s.data ?? []).map((r) => [new Date(r.bucket).toISOString(), Number(r.plays)]);
  check("stats_series theo ngày VN: 3 bucket bắt đầu 17:00Z, lượt chia đúng theo nửa đêm VN (1 / 2 / 0)", !s.error && J(rows) === J([["2026-11-30T17:00:00.000Z", 1], ["2026-12-01T17:00:00.000Z", 2], ["2026-12-02T17:00:00.000Z", 0]]), J(s.error ?? rows));
  // tuần: 7/12/2026 là thứ Hai → tuần VN bắt đầu 00:00 thứ Hai VN = chủ nhật 17:00Z
  await must(svc.from("play_events").insert([ev("2026-12-06T16:30:00Z"), ev("2026-12-06T17:30:00Z")])); // 23:30 CN 6/12 và 00:30 T2 7/12 giờ VN
  const w = await ADM.c.rpc("stats_series", { p_entity: "track", p_id: t1, p_from: "2026-11-29T17:00:00Z", p_to: "2026-12-13T17:00:00Z", p_bucket: "week" });
  const wr = (w.data ?? []).map((r) => [new Date(r.bucket).toISOString(), Number(r.plays)]);
  check("stats_series theo tuần VN: tuần bắt đầu thứ Hai 00:00 VN (29/11 là CN 17:00Z → 30/11; 6/12 17:00Z → 7/12)", !w.error && J(wr) === J([["2026-11-29T17:00:00.000Z", 4], ["2026-12-06T17:00:00.000Z", 1]]), J(w.error ?? wr));

  // Wrapped: ngày nghe nhiều nhất theo ngày VN (2 lượt 16:59Z 1/12 = ngày 1; 2 lượt sau 17:00Z = ngày 2) → ngày 2 thắng 2-1
  const wrp = await OUT.c.rpc("user_wrapped", { p_from: "2026-11-30T17:00:00Z", p_to: "2026-12-03T17:00:00Z" });
  check("Wrapped: busiestDay tính theo ngày VN (2026-12-02: 2 lượt, hơn 2026-12-01: 1 lượt)", !wrp.error && wrp.data.busiestDay === "2026-12-02", J(wrp.error ?? wrp.data?.busiestDay));
} finally {
  const errs = [];
  const del = async (p) => { const { error } = await p; if (error) errs.push(error.message); };
  if (ids.tracks.length) await del(svc.from("tracks").delete().in("id", ids.tracks));
  if (ids.playlists.length) await del(svc.from("playlists").delete().in("id", ids.playlists));
  if (ids.artists.length) await del(svc.from("artists").delete().in("id", ids.artists));
  for (const u of ids.users) { const { error } = await svc.auth.admin.deleteUser(u); if (error) errs.push(error.message); }
  if (errs.length) { fails++; console.log("FAIL  dọn dữ liệu tạm lỗi:", errs.join("; ")); }
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
