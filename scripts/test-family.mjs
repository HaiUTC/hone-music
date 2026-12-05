// Gói Family trên DB thật: link mời (một lần, hết hạn, giới hạn 3), tối đa 3 thành viên + chủ, mỗi người một gia đình, gỡ / rời trả chỗ,
// chủ mất gói → thành viên mất Premium, RLS không ghi trực tiếp, vào song song không vượt chỗ. Tự dọn.
// Cần migration 0008_billing.sql + 0009b_family.sql. Chạy: node --env-file=.env.local scripts/test-family.mjs — rồi clean-test-data.mjs --fail-if-found (CLAUDE.md).
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-fam-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const nowMs = Date.now(), DAY = 86_400_000, iso = (ms) => new Date(ms).toISOString();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const users = [];
let n = 0;
try {
  const probe = await svc.from("family_members").select("member_id").limit(1);
  if (probe.error) { console.log("Chưa chạy migration 0009b_family.sql (và 0008_billing.sql):", probe.error.message); process.exit(2); }

  const mk = async (label) => {
    const u = (await svc.auth.admin.createUser({ email: `fam-${label}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
    users.push(u.id);
    const c = createClient(url, anon, { auth: { persistSession: false } });
    const s = await c.auth.signInWithPassword({ email: u.email, password: pw });
    if (s.error) throw new Error(`login: ${s.error.message}`);
    return { id: u.id, c, name: `fam-${label}-${tag}` };
  };
  const [OWNER, R, M1, M2, M3, M4] = [await mk("owner"), await mk("r"), await mk("m1"), await mk("m2"), await mk("m3"), await mk("m4")];
  const setSub = async (uid, { plan = "family", status = "active", end = iso(nowMs + 30 * DAY) } = {}) => {
    const r = await svc.from("subscriptions").upsert({ user_id: uid, plan, interval: "month", status, current_period_end: end, cancel_at_period_end: false, stripe_subscription_id: `sub_fam_${tag}_${++n}`, last_event_at: iso(nowMs) }, { onConflict: "user_id" });
    if (r.error) throw new Error(`setSub: ${r.error.message}`);
  };
  const rpc = async (u, fn, args) => { const r = await u.c.rpc(fn, args); return { data: r.data, err: r.error?.message ?? null }; };
  const prem = async (u) => (await u.c.rpc("is_premium")).data;
  const members = async (ownerId) => ((await svc.from("family_members").select("member_id").eq("owner_id", ownerId)).data ?? []).map((r) => r.member_id);
  const join = (u, code) => rpc(u, "join_family", { invite_code: code });
  const svcInvite = async (ownerId, patch = {}) => { const r = await svc.from("family_invites").insert({ owner_id: ownerId, ...patch }).select("code").single(); if (r.error) throw new Error(`svcInvite: ${r.error.message}`); return r.data.code; };
  await setSub(R.id, { plan: "family" });

  // ── tạo lời mời
  check("user Free không tạo được lời mời", (await rpc(M4, "create_family_invite")).err?.includes("family_plan_required"));
  await setSub(OWNER.id, { plan: "individual" });
  check("gói Individual không tạo được lời mời", (await rpc(OWNER, "create_family_invite")).err?.includes("family_plan_required"));
  await setSub(OWNER.id, { plan: "family" });
  const codes = [];
  for (let i = 0; i < 3; i++) codes.push((await rpc(OWNER, "create_family_invite")).data);
  check("chủ Family tạo được 3 lời mời (mã UUID, khác nhau)", codes.every((c) => UUID.test(c ?? "")) && new Set(codes).size === 3);
  check("lời mời thứ 4 khi còn 3 link chờ → invite_limit", (await rpc(OWNER, "create_family_invite")).err?.includes("invite_limit"));

  // ── xem trước + RLS đọc
  const pv = await rpc(M1, "family_invite_preview", { invite_code: codes[0] });
  check("preview: tên chủ, còn 3 chỗ, state ok", pv.data?.[0]?.owner_name === OWNER.name && pv.data[0].seats_left === 3 && pv.data[0].state === "ok", JSON.stringify(pv));
  check("preview mã không tồn tại → không có dòng", ((await rpc(M1, "family_invite_preview", { invite_code: crypto.randomUUID() })).data ?? []).length === 0);
  const anonRes = await createClient(url, anon, { auth: { persistSession: false } }).rpc("family_invite_preview", { invite_code: codes[0] });
  check("anon không gọi được preview / join", !!anonRes.error);
  check("chỉ chủ thấy lời mời (người khác không thấy mã)", ((await OWNER.c.from("family_invites").select("code")).data ?? []).length === 3 && ((await M1.c.from("family_invites").select("code")).data ?? []).length === 0);

  // ── vào gia đình
  check("chủ tự vào gia đình mình → own_family", (await join(OWNER, codes[0])).err?.includes("own_family"));
  check("mã không tồn tại → invalid_invite", (await join(M1, crypto.randomUUID())).err?.includes("invalid_invite"));
  check("M1 vào bằng link 1 → trả về id chủ, có Premium", (await join(M1, codes[0])).data === OWNER.id && (await prem(M1)) === true);
  check("link dùng một lần: người khác dùng lại link 1 → invite_used", (await join(M4, codes[0])).err?.includes("invite_used") && (await prem(M4)) === false);
  check("người đã trong gia đình vào thêm → already_in_family (kể cả bằng link của gia đình khác)", await (async () => {
    const other = (await rpc(R, "create_family_invite")).data;
    const own = await join(M1, codes[1]);
    const foreign = await join(M1, other);
    return own.err?.includes("already_in_family") && foreign.err?.includes("already_in_family");
  })());
  check("M2, M3 vào được; chủ + 3 thành viên = 4 người", (await join(M2, codes[1])).data === OWNER.id && (await join(M3, codes[2])).data === OWNER.id && (await members(OWNER.id)).length === 3 && (await prem(M2)) === true && (await prem(M3)) === true);
  const c4 = (await rpc(OWNER, "create_family_invite")).data;
  check("người thứ 4 bị từ chối (family_full), không có Premium, link KHÔNG bị đốt", (await join(M4, c4)).err?.includes("family_full") && (await prem(M4)) === false && (await svc.from("family_invites").select("used_by").eq("code", c4).single()).data.used_by === null);
  const expired = await svcInvite(OWNER.id, { expires_at: iso(nowMs - DAY) });
  check("preview báo đầy: seats_left 0, state full", await (async () => { const p = (await rpc(M4, "family_invite_preview", { invite_code: c4 })).data?.[0]; return p?.seats_left === 0 && p.state === "full"; })());

  // ── RLS đọc / không ghi trực tiếp
  check("thành viên chỉ thấy dòng của mình; chủ thấy cả 3; người ngoài không thấy", ((await M1.c.from("family_members").select("member_id")).data ?? []).map((r) => r.member_id).join() === M1.id && ((await OWNER.c.from("family_members").select("member_id")).data ?? []).length === 3 && ((await M4.c.from("family_members").select("member_id")).data ?? []).length === 0);
  const w1 = await M4.c.from("family_members").insert({ member_id: M4.id, owner_id: OWNER.id });
  const w2 = await OWNER.c.from("family_members").insert({ member_id: M4.id, owner_id: OWNER.id });
  const w3 = await OWNER.c.from("family_members").delete().eq("member_id", M1.id);
  const w4 = await OWNER.c.from("family_invites").insert({ owner_id: OWNER.id });
  const w5 = await M1.c.from("family_members").update({ owner_id: R.id }).eq("member_id", M1.id);
  check("không ai ghi thẳng family_members / family_invites (chỉ qua RPC)", !!w1.error && !!w2.error && !!w3.error && !!w4.error && !!w5.error);
  check("… và dữ liệu không đổi", (await members(OWNER.id)).length === 3 && (await prem(M4)) === false && (await members(R.id)).length === 0);

  // ── gỡ / rời trả lại chỗ
  check("thành viên (M1) không gỡ được người khác (M2) → not_a_member", (await rpc(M1, "remove_family_member", { member: M2.id })).err?.includes("not_a_member") && (await members(OWNER.id)).length === 3);
  check("chủ khác (R) không gỡ được thành viên của OWNER", (await rpc(R, "remove_family_member", { member: M2.id })).err?.includes("not_a_member"));
  check("chủ gỡ M3 → M3 mất Premium, còn 2 thành viên", (await rpc(OWNER, "remove_family_member", { member: M3.id })).err === null && (await prem(M3)) === false && (await members(OWNER.id)).length === 2);
  check("chỗ được trả lại: M4 vào được bằng link c4", (await join(M4, c4)).data === OWNER.id && (await prem(M4)) === true && (await members(OWNER.id)).length === 3);
  check("M2 tự rời → mất Premium; rời lần nữa / user Free rời → not_a_member", (await rpc(M2, "leave_family")).err === null && (await prem(M2)) === false && (await rpc(M2, "leave_family")).err?.includes("not_a_member") && (await rpc(M3, "leave_family")).err?.includes("not_a_member"));
  check("người đã rời vào lại gia đình khác được (R)", await (async () => { const code = (await rpc(R, "create_family_invite")).data; return (await join(M2, code)).data === R.id && (await prem(M2)) === true; })());
  await rpc(M2, "leave_family");

  // ── trạng thái gói của chủ quyết định Premium của thành viên (không cần job)
  const state = async () => [await prem(OWNER), await prem(M1), await prem(M4)].join();
  check("chủ family active → chủ + 2 thành viên đều Premium", (await state()) === "true,true,true");
  await setSub(OWNER.id, { plan: "individual" });
  check("chủ hạ xuống Individual → chủ còn Premium, thành viên mất", (await state()) === "true,false,false");
  await setSub(OWNER.id, { plan: "family" });
  check("chủ lên lại Family → thành viên có lại (dòng thành viên còn nguyên)", (await state()) === "true,true,true");
  await setSub(OWNER.id, { plan: "family", status: "past_due", end: iso(nowMs - DAY) });
  check("chủ past_due trong ân hạn → cả nhà còn Premium", (await state()) === "true,true,true");
  await setSub(OWNER.id, { plan: "family", status: "past_due", end: iso(nowMs - 4 * DAY) });
  check("chủ past_due quá ân hạn → cả nhà mất Premium", (await state()) === "false,false,false");
  await setSub(OWNER.id, { plan: "family", status: "canceled" });
  check("chủ huỷ gói → thành viên mất Premium ngay", (await state()) === "false,false,false");
  check("chủ đã huỷ không tạo được lời mời mới", (await rpc(OWNER, "create_family_invite")).err?.includes("family_plan_required"));
  const dead = await svcInvite(OWNER.id);
  check("chủ hết gói: link còn hạn không dùng được → family_inactive; preview báo inactive", (await join(M3, dead)).err?.includes("family_inactive") && (await rpc(M3, "family_invite_preview", { invite_code: dead })).data?.[0]?.state === "inactive");
  await setSub(OWNER.id, { plan: "family", status: "active" });
  check("chủ đăng ký lại Family → gia đình sống lại", (await state()) === "true,true,true");

  // ── link hết hạn (chủ còn gói, còn chỗ sau khi M4 rời)
  await rpc(M4, "leave_family");
  check("link hết hạn → invite_expired dù còn chỗ; preview báo expired", (await join(M3, expired)).err?.includes("invite_expired") && (await rpc(M3, "family_invite_preview", { invite_code: expired })).data?.[0]?.state === "expired" && (await prem(M3)) === false);
  check("link hết hạn không tính vào giới hạn 3 link chờ", await (async () => {
    // OWNER còn link "dead" chưa dùng + 0 khác → tạo thêm 2 link phải được, link thứ 3 trong số "còn hạn" thì bị chặn
    const a = await rpc(OWNER, "create_family_invite"), b = await rpc(OWNER, "create_family_invite");
    return !a.err && !b.err && (await rpc(OWNER, "create_family_invite")).err?.includes("invite_limit");
  })());

  // ── nhiều người vào song song không vượt chỗ
  const clean = async (label, q) => { const r = await q; if (r.error) throw new Error(`${label}: ${r.error.message}`); };
  await clean("reset members", svc.from("family_members").delete().in("member_id", [M1.id, M2.id, M3.id, M4.id]));
  await clean("reset invites", svc.from("family_invites").delete().in("owner_id", [R.id]));
  const rc = [await svcInvite(R.id), await svcInvite(R.id), await svcInvite(R.id), await svcInvite(R.id)];
  const joiners = [M1, M2, M3, M4];
  const res = await Promise.all(joiners.map((u, i) => join(u, rc[i])));
  const ok = res.map((r, i) => (r.err === null ? joiners[i] : null)).filter(Boolean);
  check("4 người vào song song gia đình R: đúng 3 vào được, 1 bị family_full", ok.length === 3 && res.filter((r) => r.err?.includes("family_full")).length === 1 && (await members(R.id)).length === 3, JSON.stringify(res));
  check("link của người bị từ chối còn nguyên (chưa dùng)", (await svc.from("family_invites").select("code").eq("owner_id", R.id).is("used_by", null)).data.length === 1);

  // ── xoá user thành viên → dòng thành viên xoá theo, trả chỗ
  const victim = ok[0];
  const del = await svc.auth.admin.deleteUser(victim.id);
  check("xoá tài khoản thành viên → rời gia đình (cascade), trả chỗ", !del.error && (await members(R.id)).length === 2 && !(await members(R.id)).includes(victim.id), del.error?.message);
  users.splice(users.indexOf(victim.id), 1);
} finally {
  // con trước, cha sau (FK); không nuốt lỗi xoá
  const bust = (what, e) => { if (e) { fails++; console.log(`FAIL  dọn ${what}: ${e.message}`); } };
  if (users.length) {
    bust("family_members", (await svc.from("family_members").delete().in("owner_id", users)).error);
    bust("family_members (member)", (await svc.from("family_members").delete().in("member_id", users)).error);
    bust("family_invites", (await svc.from("family_invites").delete().in("owner_id", users)).error);
    bust("subscriptions", (await svc.from("subscriptions").delete().in("user_id", users)).error);
  }
  for (const id of users) bust(`user ${id}`, (await svc.auth.admin.deleteUser(id)).error);
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
