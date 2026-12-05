// Event Stripe → hành động của hone + kiểm chữ ký webhook (offline: không gọi Stripe, không cần .env.local). Chạy: node scripts/test-stripe-event-map.mjs (Node >= 22.18)
import Stripe from "stripe";
import { asUserId, mapStripeEvent, periodEndOf, snapshotFromSubscription } from "../src/use-cases/stripe-event-map.ts";
import { planFromLookupKey } from "../src/use-cases/stripe-plans.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const U = "11111111-1111-4111-8111-111111111111";
const T0 = 1_780_000_000, END = 1_782_592_000; // giây
const sub = (o = {}) => ({ id: "sub_1", status: "active", customer: "cus_1", cancel_at_period_end: false, metadata: { user_id: U }, items: { data: [{ current_period_end: END, price: { lookup_key: "family_yearly" } }] }, ...o });
const ev = (type, object, created = T0) => ({ id: "evt_1", type, created, data: { object } });
const map = (e) => mapStripeEvent(e, planFromLookupKey);

// subscription.*
let a = map(ev("customer.subscription.updated", sub()));
check("subscription.updated → snapshot đủ trường (plan, interval, user, kỳ, thời điểm event)", a.kind === "snapshot" && a.snapshot.userId === U && a.snapshot.plan === "family" && a.snapshot.interval === "year" && a.snapshot.status === "active" && a.snapshot.customerId === "cus_1" && a.snapshot.subscriptionId === "sub_1" && a.snapshot.currentPeriodEnd === new Date(END * 1000).toISOString() && a.snapshot.eventAt === new Date(T0 * 1000).toISOString() && a.snapshot.cancelAtPeriodEnd === false);
check("created / updated / deleted đều ra snapshot; deleted giữ status canceled", ["created", "updated", "deleted"].every((t) => map(ev(`customer.subscription.${t}`, sub())).kind === "snapshot") && map(ev("customer.subscription.deleted", sub({ status: "canceled" }))).snapshot.status === "canceled");
check("cancel_at_period_end=true được giữ (đã huỷ, còn tới hết kỳ)", map(ev("customer.subscription.updated", sub({ cancel_at_period_end: true }))).snapshot.cancelAtPeriodEnd === true);
// Stripe mới huỷ qua Customer Portal bằng cancel_at (cancel_at_period_end vẫn false) — ca thật Alex gặp 2026-12-05
const EV_AT = (e) => map(ev("customer.subscription.updated", sub(e))).snapshot.cancelAtPeriodEnd;
const evSec = T0; // event mặc định tạo lúc T0
check("cancel_at ở tương lai (cancel_at_period_end=false) → vẫn tính là SẼ HUỶ", EV_AT({ cancel_at: evSec + 30 * 86400 }) === true);
check("không có cancel_at / null → không huỷ", EV_AT({}) === false && EV_AT({ cancel_at: null }) === false);
check("cancel_at đã qua (gói đã kết thúc) → không tính là 'sẽ huỷ'", EV_AT({ cancel_at: evSec - 86400 }) === false && EV_AT({ cancel_at: evSec }) === false);
check("cancel_at_period_end=true vẫn thắng dù cancel_at null / đã qua", EV_AT({ cancel_at_period_end: true, cancel_at: null }) === true && EV_AT({ cancel_at_period_end: true, cancel_at: evSec - 5 }) === true);
check("cancel_at không phải số (rác) → không huỷ", EV_AT({ cancel_at: "soon" }) === false && EV_AT({ cancel_at: NaN }) === false);
check("past_due / unpaid / incomplete giữ nguyên status gốc", ["past_due", "unpaid", "incomplete", "trialing"].every((s) => map(ev("customer.subscription.updated", sub({ status: s }))).snapshot.status === s));
check("kỳ nằm ở items.data[0] (API mới)", periodEndOf(sub()) === new Date(END * 1000).toISOString());
check("kỳ dự phòng ở subscription.current_period_end (API cũ)", periodEndOf(sub({ current_period_end: END + 5, items: { data: [{ price: { lookup_key: "family_yearly" } }] } })) === new Date((END + 5) * 1000).toISOString());
check("item ưu tiên hơn subscription khi có cả hai", periodEndOf(sub({ current_period_end: END + 99 })) === new Date(END * 1000).toISOString());
check("không có kỳ ở đâu → null (không bịa ngày)", periodEndOf(sub({ items: { data: [{ price: { lookup_key: "family_yearly" } }] } })) === null);
check("customer là object (đã expand) vẫn lấy được id", map(ev("customer.subscription.updated", sub({ customer: { id: "cus_9" } }))).snapshot.customerId === "cus_9");
check("lookup_key lạ → bỏ qua (unknown_plan), không ghi bậy", (() => { const r = map(ev("customer.subscription.updated", sub({ items: { data: [{ current_period_end: END, price: { lookup_key: "duo_monthly" } }] } }))); return r.kind === "ignore" && r.reason === "unknown_plan"; })());
check("thiếu lookup_key / thiếu item → bỏ qua", map(ev("customer.subscription.updated", sub({ items: { data: [{ current_period_end: END, price: { lookup_key: null } }] } }))).kind === "ignore" && map(ev("customer.subscription.updated", sub({ items: { data: [] } }))).kind === "ignore");
check("metadata.user_id rác / thiếu → userId null (sẽ tra theo customer)", map(ev("customer.subscription.updated", sub({ metadata: { user_id: "hacker'; drop" } }))).snapshot.userId === null && map(ev("customer.subscription.updated", sub({ metadata: null }))).snapshot.userId === null && map(ev("customer.subscription.updated", sub({ metadata: {} }))).snapshot.userId === null);
check("asUserId chỉ nhận UUID", asUserId(U) === U && asUserId("x") === null && asUserId(null) === null && asUserId(5) === null);
check("snapshotFromSubscription dùng eventAt truyền vào", snapshotFromSubscription(sub(), planFromLookupKey, "2026-01-02T03:04:05.000Z").eventAt === "2026-01-02T03:04:05.000Z");

// checkout.session.completed
const sess = (o = {}) => ({ id: "cs_test_1", mode: "subscription", subscription: "sub_1", customer: "cus_1", client_reference_id: U, ...o });
a = map(ev("checkout.session.completed", sess()));
check("checkout.completed (subscription) → action checkout có sub / customer / user", a.kind === "checkout" && a.subscriptionId === "sub_1" && a.customerId === "cus_1" && a.userId === U && a.sessionId === "cs_test_1");
check("checkout: subscription đã expand (object) vẫn lấy id", map(ev("checkout.session.completed", sess({ subscription: { id: "sub_7" } }))).subscriptionId === "sub_7");
check("checkout mode payment / thiếu subscription → bỏ qua", map(ev("checkout.session.completed", sess({ mode: "payment" }))).kind === "ignore" && map(ev("checkout.session.completed", sess({ subscription: null }))).kind === "ignore");
check("checkout: client_reference_id không phải UUID → userId null", map(ev("checkout.session.completed", sess({ client_reference_id: "abc" }))).userId === null);

// loại khác
check("invoice.payment_failed → chỉ log (trạng thái đến từ subscription.updated)", map(ev("invoice.payment_failed", { id: "in_1" })).kind === "log");
check("event không quan tâm → bỏ qua", ["customer.created", "invoice.paid", "charge.succeeded", "customer.subscription.paused", ""].every((t) => map(ev(t, {})).kind === "ignore"));

// chữ ký webhook — chính hàm route dùng (Stripe.webhooks.constructEvent), tính offline
const secret = "whsec_test_secret_123", payload = JSON.stringify({ id: "evt_sig", object: "event", type: "customer.created", created: T0, data: { object: {} } });
const header = Stripe.webhooks.generateTestHeaderString({ payload, secret });
check("chữ ký đúng → dựng được event", Stripe.webhooks.constructEvent(payload, header, secret).id === "evt_sig");
const throws = (f) => { try { f(); return false; } catch { return true; } };
check("chữ ký sai (secret khác) → từ chối", throws(() => Stripe.webhooks.constructEvent(payload, header, "whsec_other")));
check("body bị sửa 1 ký tự → từ chối", throws(() => Stripe.webhooks.constructEvent(payload.replace("evt_sig", "evt_sih"), header, secret)));
check("header rác / rỗng → từ chối", throws(() => Stripe.webhooks.constructEvent(payload, "garbage", secret)) && throws(() => Stripe.webhooks.constructEvent(payload, "", secret)));
check("timestamp quá cũ (> 5 phút) → từ chối (chống replay)", throws(() => Stripe.webhooks.constructEvent(payload, Stripe.webhooks.generateTestHeaderString({ payload, secret, timestamp: Math.floor(Date.now() / 1000) - 3600 }), secret)));

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
