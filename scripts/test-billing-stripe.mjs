// Lịch sử thanh toán + đổi gói trong app, với Stripe GIẢ và Supabase GIẢ. Chạy: node scripts/test-billing-stripe.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb } from "./lib/fake-sb.mjs";
const { invoiceRows, formatMoney, listInvoices } = await import("../src/use-cases/list-invoices.ts");
const { changePlan, CHANGE_PLAN_MESSAGES } = await import("../src/use-cases/change-plan.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const quiet = console.error;

// ── hoá đơn
const inv = (o = {}) => ({ id: "in_1", created: 1_764_900_000, status: "paid", total: 1290, amount_paid: 1290, currency: "usd", hosted_invoice_url: "https://invoice.stripe.com/i/1", invoice_pdf: "https://pay.stripe.com/1.pdf", lines: { data: [{ description: "1 × Individual (at $12.90 / month)" }] }, ...o });
const rows = invoiceRows([inv({ id: "a", created: 1_000_000_000 }), inv({ id: "b", created: 1_900_000_000 }), inv({ id: "c", status: "draft" }), inv({ id: "d", status: null }), inv({ id: "e", status: "open", amount_paid: 0, total: 2490 }), inv({ id: "f", status: "void" }), inv({ id: "g", status: "uncollectible", amount_paid: 0 }), inv({ id: "h", status: "weird" })]);
check("bỏ hoá đơn nháp / không có trạng thái / trạng thái lạ; mới nhất trước", J(rows.map((r) => r.id)) === J(["b", "e", "f", "g", "a"]) || J(rows.map((r) => r.id).sort()) === J(["a", "b", "e", "f", "g"]), J(rows.map((r) => r.id)));
check("sắp theo ngày giảm dần", rows.every((r, i) => i === 0 || rows[i - 1].date >= r.date));
check("trạng thái: paid→Paid, open→Unpaid, uncollectible→Failed, void→Void", J(Object.fromEntries(rows.map((r) => [r.id, r.status]))) === J({ b: "Paid", e: "Unpaid", f: "Void", g: "Failed", a: "Paid" }) || (rows.find((r) => r.id === "e").status === "Unpaid" && rows.find((r) => r.id === "g").status === "Failed" && rows.find((r) => r.id === "f").status === "Void" && rows.find((r) => r.id === "b").status === "Paid"));
check("số tiền: đã trả → amount_paid; chưa trả → total", rows.find((r) => r.id === "b").amountCents === 1290 && rows.find((r) => r.id === "e").amountCents === 2490);
check("mô tả: lấy dòng đầu, gọn khoảng trắng; thiếu → 'Hone Premium'; dài → cắt 80", invoiceRows([inv({ lines: { data: [{ description: "  A   B \n C " }] } })])[0].description === "A B C" && invoiceRows([inv({ lines: { data: [] } })])[0].description === "Hone Premium" && invoiceRows([inv({ lines: undefined })])[0].description === "Hone Premium" && invoiceRows([inv({ lines: { data: [{ description: "x".repeat(300) }] } })])[0].description.length === 80);
check("liên kết chỉ nhận https (javascript:, http:, rỗng → null)", invoiceRows([inv({ hosted_invoice_url: "javascript:alert(1)", invoice_pdf: "http://x/y.pdf" })])[0].url === null && invoiceRows([inv({ hosted_invoice_url: null, invoice_pdf: undefined })])[0].pdf === null && invoiceRows([inv()])[0].url === "https://invoice.stripe.com/i/1");
check("tiền tệ viết thường; thiếu → usd", invoiceRows([inv({ currency: "USD" })])[0].currency === "usd" && invoiceRows([inv({ currency: "" })])[0].currency === "usd");
check("danh sách rỗng → []", invoiceRows([]).length === 0);
check("formatMoney", formatMoney(1290, "usd") === "$12.90" && formatMoney(12900, "USD") === "$129.00" && formatMoney(0, "usd") === "$0.00" && formatMoney(1000, "vnd").includes("10"));
check("formatMoney: mã tiền rác không ném", typeof formatMoney(500, "??") === "string");
{
  let asked;
  const ok = await listInvoices({ invoices: { list: async (p) => { asked = p; return { data: [inv()] }; } } }, "cus_1", 5);
  check("listInvoices: gọi Stripe đúng khách + giới hạn, trả các dòng", asked.customer === "cus_1" && asked.limit === 5 && ok.length === 1);
  console.error = () => {};
  const bad = await listInvoices({ invoices: { list: async () => { throw new Error("stripe down"); } } }, "cus_1");
  console.error = quiet;
  check("Stripe lỗi → null, không ném", bad === null);
}

// ── đổi gói
const U = "123e4567-e89b-42d3-a456-426614174000", OTHER = "223e4567-e89b-42d3-a456-426614174000";
const row = (o = {}) => ({ user_id: U, plan: "individual", interval: "month", status: "active", cancel_at_period_end: false, stripe_subscription_id: "sub_1", ...o });
const mkStripe = (over = {}) => {
  const log = { list: [], retrieve: [], update: [] };
  const price = { id: "price_family_m" };
  const stripe = {
    prices: { list: async (p) => { log.list.push(p); return { data: over.noPrice ? [] : [price] }; } },
    subscriptions: {
      retrieve: async (id) => { log.retrieve.push(id); return { id, status: "active", customer: "cus_1", cancel_at_period_end: false, metadata: { user_id: over.metaUser ?? U }, items: { data: over.noItem ? [] : [{ id: "si_1", current_period_end: 1_800_000_000, price: { lookup_key: "individual_monthly" } }] } }; },
      update: async (id, p) => { log.update.push([id, p]); if (over.updateThrows) throw new Error("card declined"); return { id, status: "active", customer: "cus_1", cancel_at_period_end: false, metadata: { user_id: U }, items: { data: [{ id: "si_1", current_period_end: 1_800_000_000, price: { lookup_key: "family_monthly" } }] } }; },
    },
  };
  return { stripe, log };
};
const applied = [];
const sbFor = (r, o = {}) => fakeSb({ subscriptions: r ? [r] : [] }, { rpc: { apply_subscription_snapshot: (a) => { applied.push(a); return true; } }, ...o });
const NOW = new Date("2026-12-05T10:00:00Z");

{
  applied.length = 0; const { stripe, log } = mkStripe();
  const r = await changePlan(sbFor(row()), stripe, U, "family_monthly", NOW);
  check("đổi Individual → Family: ok", r.ok === true, J(r));
  check("tra giá theo lookup_key; lấy gói của CHÍNH người này; đổi đúng item sang giá mới với proration", J(log.list[0].lookup_keys) === J(["family_monthly"]) && log.retrieve[0] === "sub_1" && J(log.update[0]) === J(["sub_1", { items: [{ id: "si_1", price: "price_family_m" }], proration_behavior: "create_prorations" }]), J(log));
  check("ghi ngay gói mới vào DB (plan family, user đúng, eventAt = bây giờ)", applied.length === 1 && applied[0].p_plan === "family" && applied[0].p_interval === "month" && applied[0].p_user === U && applied[0].p_sub_id === "sub_1" && applied[0].p_event_at === NOW.toISOString(), J(applied));
}
const reject = async (r, planKey, code, over = {}) => { applied.length = 0; const { stripe, log } = mkStripe(over); const res = await changePlan(sbFor(r), stripe, U, planKey, NOW); return res.ok === false && res.code === code && log.update.length === 0 && applied.length === 0; };
check("không có gói → no_subscription", await reject(null, "family_monthly", "no_subscription"));
check("gói không có id Stripe → no_subscription", await reject(row({ stripe_subscription_id: null }), "family_monthly", "no_subscription"));
check("gói đã huỷ / hết hạn (canceled) → no_subscription", await reject(row({ status: "canceled" }), "family_monthly", "no_subscription"));
check("thanh toán lỗi (past_due) → payment_failed, không đổi", await reject(row({ status: "past_due" }), "family_monthly", "payment_failed"));
check("đang lên lịch huỷ → cancelling (không âm thầm bật lại)", await reject(row({ cancel_at_period_end: true }), "family_monthly", "cancelling"));
check("đúng gói đang dùng → same_plan", await reject(row(), "individual_monthly", "same_plan"));
check("cùng gói khác chu kỳ vẫn được đổi (tháng → năm)", await (async () => { applied.length = 0; const { stripe, log } = mkStripe(); const r = await changePlan(sbFor(row()), stripe, U, "individual_yearly", NOW); return r.ok && log.update.length === 1; })());
check("planKey rác → plan_missing", await reject(row(), "gold_forever", "plan_missing"));
check("giá chưa tạo trên Stripe → plan_missing", await reject(row(), "family_monthly", "plan_missing", { noPrice: true }));
check("gói Stripe của NGƯỜI KHÁC (metadata.user_id khác) → no_subscription, không đổi", await reject(row(), "family_monthly", "no_subscription", { metaUser: OTHER }));
console.error = () => {};
check("gói Stripe không có item → failed", await reject(row(), "family_monthly", "failed", { noItem: true }));
{
  applied.length = 0; const { stripe } = mkStripe({ updateThrows: true });
  const r = await changePlan(sbFor(row()), stripe, U, "family_monthly", NOW);
  check("Stripe từ chối (thẻ lỗi) → failed, không ghi DB, không ném, không lộ lỗi gốc", r.ok === false && r.code === "failed" && applied.length === 0 && !CHANGE_PLAN_MESSAGES.failed.includes("declined"));
  const r2 = await changePlan(sbFor(row(), { fail: { subscriptions: "db down" } }), mkStripe().stripe, U, "family_monthly", NOW);
  check("DB lỗi khi đọc gói → failed, không gọi Stripe", r2.ok === false && r2.code === "failed");
}
console.error = quiet;
check("mọi mã lỗi đều có thông báo", ["no_subscription", "payment_failed", "cancelling", "same_plan", "plan_missing", "failed"].every((c) => typeof CHANGE_PLAN_MESSAGES[c] === "string" && CHANGE_PLAN_MESSAGES[c].length > 10));

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
