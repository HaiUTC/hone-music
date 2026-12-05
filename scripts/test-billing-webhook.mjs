// Webhook Stripe qua app thật ($BASE, mặc định :3100): chữ ký sai → 400, event hợp lệ → ghi gói, trùng → bỏ qua, event cũ → bỏ qua. Supabase thật, tự dọn.
// Event ký bằng Stripe.webhooks.generateTestHeaderString với STRIPE_WEBHOOK_SECRET của .env.local (server phải chạy cùng secret) — không gọi Stripe API.
// Cần migration 0008 và `pnpm build && pnpm start -p 3100`. Chạy: node --env-file=.env.local scripts/test-billing-webhook.mjs — rồi clean-test-data.mjs --fail-if-found.
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, STRIPE_WEBHOOK_SECRET: secret } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now();
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const T = Math.floor(Date.now() / 1000) - 600; // giây; các event cách nhau 10s trở lên

if (!secret) { console.log("Chưa cấu hình STRIPE_WEBHOOK_SECRET trong .env.local (cũng phải có ở server đang chạy)"); process.exit(2); }

const users = [], eventIds = [];
let seq = 0;
const post = async (body, header) => {
  const r = await fetch(`${base}/api/billing/webhook`, { method: "POST", headers: { "content-type": "application/json", ...(header ? { "stripe-signature": header } : {}) }, body, redirect: "manual" });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const signed = (event) => { const payload = JSON.stringify(event); return post(payload, Stripe.webhooks.generateTestHeaderString({ payload, secret })); };
const subEvent = (uid, { type = "customer.subscription.updated", status = "active", lookup = "individual_monthly", at, subId, evId, customer }) => {
  const id = evId ?? `evt_test_${tag}_${++seq}`; eventIds.push(id);
  return { id, object: "event", type, created: at, data: { object: { id: subId, object: "subscription", status, customer, cancel_at_period_end: false, metadata: { user_id: uid }, items: { data: [{ current_period_end: T + 30 * 86400, price: { lookup_key: lookup } }] } } } };
};
const subRow = async (uid) => (await svc.from("subscriptions").select("*").eq("user_id", uid).maybeSingle()).data;
const prem = async (uid) => (await svc.rpc("is_premium", { uid })).data;

try {
  const probe = await svc.from("stripe_events").select("id").limit(1);
  if (probe.error) { console.log("Chưa chạy migration 0008_billing.sql:", probe.error.message); process.exit(2); }

  const u = (await svc.auth.admin.createUser({ email: `hook-a-${tag}@example.com`, password: "Test-hook-9!x", email_confirm: true })).data.user;
  users.push(u.id);
  const S = `sub_hook_${tag}`, CUS = `cus_hook_${tag}`;

  // ── chữ ký
  const body = JSON.stringify({ id: `evt_test_${tag}_x`, type: "customer.created", created: T, data: { object: {} } });
  check("không có header chữ ký → 400", (await post(body)).status === 400);
  check("chữ ký sai → 400", (await post(body, "t=1,v1=deadbeef")).status === 400);
  check("chữ ký đúng nhưng body bị sửa → 400", (await post(body.replace("customer.created", "customer.deleted"), Stripe.webhooks.generateTestHeaderString({ payload: body, secret }))).status === 400);
  check("ký bằng secret khác → 400", (await post(body, Stripe.webhooks.generateTestHeaderString({ payload: body, secret: "whsec_other" }))).status === 400);
  check("chữ ký đúng, event không quan tâm → 200 (không ghi gì)", (await signed({ id: `evt_test_${tag}_y`, object: "event", type: "customer.created", created: T, data: { object: {} } })).status === 200 && (await subRow(u.id)) === null);
  eventIds.push(`evt_test_${tag}_y`);
  check("GET không được phép (405)", (await fetch(`${base}/api/billing/webhook`, { redirect: "manual" })).status === 405);

  // ── ghi gói + idempotent + bỏ event cũ
  const e1 = subEvent(u.id, { type: "customer.subscription.created", status: "active", at: T, subId: S, customer: CUS });
  const r1 = await signed(e1);
  check("subscription.created hợp lệ → 200, applied", r1.status === 200 && r1.json?.applied === true, JSON.stringify(r1));
  check("… gói được ghi (individual / month / active) và user thành Premium", (await subRow(u.id))?.status === "active" && (await subRow(u.id))?.plan === "individual" && (await prem(u.id)) === true);
  const rDup = await signed(e1);
  check("cùng event id giao lại → 200 duplicate, không làm lại", rDup.status === 200 && rDup.json?.duplicate === true, JSON.stringify(rDup));
  check("event đã ghi sổ stripe_events", (await svc.from("stripe_events").select("id").eq("id", e1.id)).data.length === 1);
  const rOld = await signed(subEvent(u.id, { status: "canceled", at: T - 10, subId: S, customer: CUS }));
  check("event CŨ hơn đến muộn → 200 nhưng bỏ qua (stale), vẫn Premium", rOld.status === 200 && rOld.json?.applied === false && rOld.json?.reason === "stale" && (await prem(u.id)) === true, JSON.stringify(rOld));
  const rNew = await signed(subEvent(u.id, { status: "canceled", type: "customer.subscription.deleted", at: T + 10, subId: S, customer: CUS }));
  check("event MỚI hơn (deleted/canceled) → áp dụng, mất Premium", rNew.status === 200 && rNew.json?.applied === true && (await prem(u.id)) === false, JSON.stringify(rNew));
  const rUp = await signed(subEvent(u.id, { status: "active", lookup: "family_yearly", at: T + 20, subId: S, customer: CUS }));
  check("đổi gói qua event (family / year) → cập nhật", rUp.json?.applied === true && (await subRow(u.id))?.plan === "family" && (await subRow(u.id))?.interval === "year");

  // ── tra user theo customer khi metadata thiếu
  const noMeta = subEvent(u.id, { status: "past_due", at: T + 30, subId: S, customer: CUS });
  noMeta.data.object.metadata = {};
  await svc.from("billing_customers").upsert({ user_id: u.id, stripe_customer_id: CUS }, { onConflict: "user_id" }).then((r) => { if (r.error) throw new Error(r.error.message); });
  const rCus = await signed(noMeta);
  check("metadata thiếu user_id → tra theo billing_customers (past_due được ghi)", rCus.json?.applied === true && (await subRow(u.id))?.status === "past_due", JSON.stringify(rCus));

  // ── event không dùng được
  const rUnknown = await signed(subEvent(u.id, { lookup: "duo_monthly", at: T + 40, subId: S, customer: CUS }));
  check("lookup_key lạ → 200, bỏ qua (unknown_plan), gói không đổi", rUnknown.status === 200 && rUnknown.json?.reason === "unknown_plan" && (await subRow(u.id))?.status === "past_due", JSON.stringify(rUnknown));
  const ghost = subEvent(crypto.randomUUID(), { at: T + 50, subId: `sub_ghost_${tag}`, customer: `cus_ghost_${tag}` });
  const rGhost = await signed(ghost);
  check("user không tồn tại → 200 bỏ qua (user_gone), không bắt Stripe gửi lại", rGhost.status === 200 && rGhost.json?.reason === "user_gone", JSON.stringify(rGhost));
  const nobody = subEvent(u.id, { at: T + 60, subId: `sub_nobody_${tag}`, customer: `cus_nobody_${tag}` });
  nobody.data.object.metadata = {};
  const rNobody = await signed(nobody);
  check("không có metadata và customer lạ → 200 bỏ qua (no_user)", rNobody.status === 200 && rNobody.json?.reason === "no_user", JSON.stringify(rNobody));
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
