// Quyền Premium trên DB thật: is_premium (từng trạng thái, ân hạn, admin, chống dò), RLS bảng billing, apply_subscription_snapshot (nguyên tử, bỏ event cũ). Tự dọn.
// Cần migration 0008_billing.sql. (Phần is_premium của thành viên Family nằm ở test-family, cần thêm 0009b.)
// Chạy: node --env-file=.env.local scripts/test-entitlements.mjs — rồi chạy clean-test-data.mjs --fail-if-found (CLAUDE.md).
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-ent-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const nowMs = Date.now(), DAY = 86_400_000, iso = (ms) => new Date(ms).toISOString();

const users = [], eventIds = [];
let n = 0;
try {
  const probe = await svc.from("subscriptions").select("user_id").limit(1);
  if (probe.error) { console.log("Chưa chạy migration 0008_billing.sql:", probe.error.message); process.exit(2); }

  const mk = async (label, role) => {
    const u = (await svc.auth.admin.createUser({ email: `ent-${label}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
    users.push(u.id);
    if (role) { const r = await svc.from("profiles").update({ role }).eq("id", u.id); if (r.error) throw new Error(`set role: ${r.error.message}`); }
    const c = createClient(url, anon, { auth: { persistSession: false } });
    const s = await c.auth.signInWithPassword({ email: u.email, password: pw });
    if (s.error) throw new Error(`login: ${s.error.message}`);
    return { id: u.id, c };
  };
  const [A, B, ADM] = [await mk("a"), await mk("b"), await mk("adm", "admin")];
  const subRow = async (uid) => (await svc.from("subscriptions").select("*").eq("user_id", uid).maybeSingle()).data;
  const setSub = async (uid, { plan = "individual", status = "active", end = iso(nowMs + 30 * DAY), cancel = false } = {}) => {
    const r = await svc.from("subscriptions").upsert({ user_id: uid, plan, interval: "month", status, current_period_end: end, cancel_at_period_end: cancel, stripe_subscription_id: `sub_ent_${tag}_${++n}`, last_event_at: iso(nowMs) }, { onConflict: "user_id" });
    if (r.error) throw new Error(`setSub: ${r.error.message}`);
  };
  const prem = async (c, uid) => (await c.rpc("is_premium", uid ? { uid } : {})).data;
  const apply = (uid, o) => svc.rpc("apply_subscription_snapshot", { p_user: uid, p_plan: o.plan ?? "individual", p_interval: "month", p_status: o.status ?? "active", p_period_end: o.end ?? iso(nowMs + 30 * DAY), p_cancel_at_period_end: !!o.cancel, p_sub_id: o.sub, p_event_at: iso(o.at) });

  // ── is_premium theo trạng thái gói
  check("user mới, chưa gói → không Premium", (await prem(A.c)) === false);
  for (const [status, end, want, label] of [
    ["active", iso(nowMs + 30 * DAY), true, "active"],
    ["trialing", iso(nowMs + 30 * DAY), true, "trialing"],
    ["canceled", iso(nowMs + 30 * DAY), false, "canceled"],
    ["unpaid", iso(nowMs - DAY), false, "unpaid"],
    ["incomplete", null, false, "incomplete"],
    ["past_due", iso(nowMs - DAY), true, "past_due hết kỳ 1 ngày (trong ân hạn 3 ngày)"],
    ["past_due", iso(nowMs - 4 * DAY), false, "past_due quá ân hạn (4 ngày)"],
    ["past_due", null, false, "past_due không có kỳ"],
  ]) {
    await setSub(A.id, { status, end });
    check(`is_premium: ${label} → ${want}`, (await prem(A.c)) === want);
  }

  // ── chống dò + quyền gọi
  await setSub(B.id, { status: "active" });
  check("user thường hỏi về chính mình → thấy đúng", (await prem(B.c)) === true && (await prem(B.c, B.id)) === true);
  await setSub(A.id, { status: "canceled" });
  check("user thường hỏi về người khác → luôn false (không dò được)", (await prem(A.c, B.id)) === false);
  check("admin hỏi về người khác → đúng thực tế", (await prem(ADM.c, B.id)) === true && (await prem(ADM.c, A.id)) === false);
  check("service role hỏi ai cũng được", (await prem(svc, B.id)) === true && (await prem(svc, A.id)) === false);
  check("admin luôn Premium dù không có gói", (await subRow(ADM.id)) === null && (await prem(ADM.c)) === true);
  const anonClient = createClient(url, anon, { auth: { persistSession: false } });
  const anonRes = await anonClient.rpc("is_premium", { uid: B.id });
  check("anon (chưa đăng nhập) không gọi được is_premium", !!anonRes.error && anonRes.data !== true, JSON.stringify(anonRes));
  check("uid null → false", (await svc.rpc("is_premium", { uid: null })).data === false);

  // ── RLS các bảng billing
  const ownRows = (await A.c.from("subscriptions").select("user_id")).data ?? [];
  check("user đọc được gói của MÌNH, chỉ của mình", ownRows.length === 1 && ownRows[0].user_id === A.id);
  check("user khác (B) không thấy gói của A", ((await B.c.from("subscriptions").select("user_id").eq("user_id", A.id)).data ?? []).length === 0);
  const before = await subRow(A.id);
  const ins = await A.c.from("subscriptions").insert({ user_id: B.id, plan: "family", interval: "year", status: "active" });
  const upd = await A.c.from("subscriptions").update({ status: "active", plan: "family" }).eq("user_id", A.id);
  const del = await A.c.from("subscriptions").delete().eq("user_id", A.id);
  const after = await subRow(A.id);
  check("user KHÔNG ghi được subscriptions (insert / update / delete đều bị chặn)", !!ins.error && !!upd.error && !!del.error, JSON.stringify([ins.error?.code, upd.error?.code, del.error?.code]));
  check("… và dữ liệu không đổi, vẫn không Premium", after?.status === before.status && after?.plan === before.plan && (await prem(A.c)) === false);
  check("user KHÔNG ghi được billing_customers", !!(await A.c.from("billing_customers").insert({ user_id: A.id, stripe_customer_id: `cus_hack_${tag}` })).error);
  await svc.from("billing_customers").upsert({ user_id: B.id, stripe_customer_id: `cus_ent_${tag}` }, { onConflict: "user_id" }).then((r) => { if (r.error) throw new Error(r.error.message); });
  check("user đọc được customer của mình; không thấy của người khác", ((await B.c.from("billing_customers").select("stripe_customer_id")).data ?? []).length === 1 && ((await A.c.from("billing_customers").select("stripe_customer_id")).data ?? []).length === 0);
  eventIds.push(`evt_ent_${tag}`);
  const ev = await svc.from("stripe_events").insert({ id: `evt_ent_${tag}`, type: "test.event" });
  check("service role ghi được stripe_events", !ev.error, ev.error?.message);
  const evRead = await A.c.from("stripe_events").select("id");
  check("user KHÔNG đọc / ghi được stripe_events", !(evRead.data?.length) && !!(await A.c.from("stripe_events").insert({ id: `evt_hack_${tag}`, type: "x" })).error);
  check("trùng id stripe_events → lỗi 23505 (cơ sở chống xử lý trùng)", (await svc.from("stripe_events").insert({ id: `evt_ent_${tag}`, type: "dup" })).error?.code === "23505");

  // ── apply_subscription_snapshot
  const C = await mk("c");
  const t0 = nowMs - 60_000, S1 = `sub_snap_${tag}_1`, S2 = `sub_snap_${tag}_2`;
  check("user thường KHÔNG gọi được apply_subscription_snapshot", !!(await A.c.rpc("apply_subscription_snapshot", { p_user: A.id, p_plan: "family", p_interval: "month", p_status: "active", p_period_end: null, p_cancel_at_period_end: false, p_sub_id: "sub_hack", p_event_at: iso(t0) })).error && (await prem(A.c)) === false);
  check("snapshot đầu tiên → ghi (true), thành Premium", (await apply(C.id, { sub: S1, status: "active", at: t0 })).data === true && (await prem(svc, C.id)) === true);
  const r1 = await subRow(C.id);
  check("dòng ghi đúng plan / kỳ / sub id", r1.plan === "individual" && r1.stripe_subscription_id === S1 && r1.status === "active" && new Date(r1.last_event_at).getTime() === t0);
  check("event CŨ hơn (cùng gói) → bỏ qua (false), không ghi đè", (await apply(C.id, { sub: S1, status: "canceled", at: t0 - 5000 })).data === false && (await subRow(C.id)).status === "active");
  check("cùng event giao lại (idempotent) → vẫn ghi được, kết quả không đổi", (await apply(C.id, { sub: S1, status: "active", at: t0 })).data === true && (await subRow(C.id)).status === "active");
  check("event MỚI hơn → ghi (past_due, cancel_at_period_end)", (await apply(C.id, { sub: S1, status: "past_due", cancel: true, end: iso(nowMs - DAY), at: t0 + 1000 })).data === true && (await subRow(C.id)).status === "past_due" && (await subRow(C.id)).cancel_at_period_end === true);
  check("event `deleted` muộn của gói CŨ không xoá Premium của gói MỚI", await (async () => {
    await apply(C.id, { sub: S2, status: "active", at: t0 + 2000 }); // gói mới (khác id) đang sống
    const late = await apply(C.id, { sub: S1, status: "canceled", at: t0 + 3000 }); // event của gói cũ, đến muộn nhưng "mới hơn" theo giờ
    const row = await subRow(C.id);
    return late.data === false && row.stripe_subscription_id === S2 && row.status === "active" && (await prem(svc, C.id)) === true;
  })());
  check("gói đang lưu đã chết → gói mới (khác id) ghi đè được; created_at làm mới", await (async () => {
    await apply(C.id, { sub: S2, status: "canceled", at: t0 + 4000 });
    const old = await subRow(C.id);
    await new Promise((r) => setTimeout(r, 30));
    const res = await apply(C.id, { sub: `sub_snap_${tag}_3`, status: "active", at: t0 + 5000 });
    const row = await subRow(C.id);
    return res.data === true && row.stripe_subscription_id === `sub_snap_${tag}_3` && new Date(row.created_at) > new Date(old.created_at);
  })());
  const bad = await apply("00000000-0000-4000-8000-000000000000", { sub: `sub_snap_${tag}_x`, at: t0 });
  check("user không tồn tại → lỗi FK 23503 (app coi là user_gone, không thử lại)", bad.error?.code === "23503", JSON.stringify(bad.error));
  check("plan / interval / status sai bị CHECK chặn", !!(await svc.rpc("apply_subscription_snapshot", { p_user: C.id, p_plan: "duo", p_interval: "month", p_status: "active", p_period_end: null, p_cancel_at_period_end: false, p_sub_id: "sub_bad", p_event_at: iso(t0) })).error);

  // nhiều event chạy song song, thứ tự lộn xộn → cuối cùng là event có thời điểm lớn nhất
  const D = await mk("d");
  const SD = `sub_snap_${tag}_d`, base = nowMs - 120_000;
  const steps = [[3, "past_due"], [1, "trialing"], [5, "canceled"], [2, "unpaid"], [4, "active"]];
  const results = await Promise.all(steps.map(([sec, status]) => apply(D.id, { sub: SD, status, at: base + sec * 1000 })));
  const final = await subRow(D.id);
  check("5 event song song, thứ tự ngẫu nhiên: không lỗi, kết quả là event mới nhất (canceled @ +5s)", results.every((r) => !r.error) && final.status === "canceled" && new Date(final.last_event_at).getTime() === base + 5000, JSON.stringify([results.map((r) => r.error?.message), final]));

  // xoá user → dọn billing theo (cascade)
  const gone = await svc.auth.admin.deleteUser(D.id);
  check("xoá user → gói của họ bị xoá theo (cascade)", !gone.error && (await subRow(D.id)) === null, gone.error?.message);
  users.splice(users.indexOf(D.id), 1);
} finally {
  // con trước, cha sau (FK); không nuốt lỗi xoá
  const bust = (what, e) => { if (e) { fails++; console.log(`FAIL  dọn ${what}: ${e.message}`); } };
  if (users.length) {
    bust("subscriptions", (await svc.from("subscriptions").delete().in("user_id", users)).error);
    bust("billing_customers", (await svc.from("billing_customers").delete().in("user_id", users)).error);
  }
  if (eventIds.length) bust("stripe_events", (await svc.from("stripe_events").delete().in("id", eventIds)).error);
  for (const id of users) bust(`user ${id}`, (await svc.auth.admin.deleteUser(id)).error);
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
