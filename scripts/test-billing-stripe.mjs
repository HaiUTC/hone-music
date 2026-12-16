// Lịch sử thanh toán + đổi gói trong app, với Stripe GIẢ và Supabase GIẢ. Chạy: node scripts/test-billing-stripe.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb } from "./lib/fake-sb.mjs";
const { invoiceRows, formatMoney, listInvoices } = await import("../src/use-cases/list-invoices.ts");
const { changePlan, previewPlanChange, CHANGE_PLAN_MESSAGES } = await import("../src/use-cases/change-plan.ts");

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
check("mô tả: lấy dòng đầu, gọn khoảng trắng; thiếu → 'Rhythm Premium'; dài → cắt 80", invoiceRows([inv({ lines: { data: [{ description: "  A   B \n C " }] } })])[0].description === "A B C" && invoiceRows([inv({ lines: { data: [] } })])[0].description === "Rhythm Premium" && invoiceRows([inv({ lines: undefined })])[0].description === "Rhythm Premium" && invoiceRows([inv({ lines: { data: [{ description: "x".repeat(300) }] } })])[0].description.length === 80);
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
  check("tra giá theo lookup_key; lấy gói của CHÍNH người này; đổi đúng item sang giá mới, lập hoá đơn + trừ thẻ ngay phần chênh (always_invoice)", J(log.list[0].lookup_keys) === J(["family_monthly"]) && log.retrieve[0] === "sub_1" && J(log.update[0]) === J(["sub_1", { items: [{ id: "si_1", price: "price_family_m" }], proration_behavior: "always_invoice", payment_behavior: "error_if_incomplete" }]), J(log));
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

// ── xem trước đổi gói (hộp xác nhận)
{
  const previews = [];
  const withPreview = (over = {}, pv = {}) => {
    const m = mkStripe(over);
    m.stripe.invoices = { createPreview: async (p) => { previews.push(p); if (pv.throws) throw new Error("stripe down"); return { amount_due: pv.due ?? 1200, total: pv.total ?? pv.due ?? 1200, currency: "USD", lines: { data: pv.lines ?? [{ period: { end: 1_800_000_000 } }, { period: { end: 1_790_000_000 } }] } }; } };
    return m;
  };
  applied.length = 0; previews.length = 0;
  const m = withPreview({}, { due: 1200 });
  const r = await previewPlanChange(sbFor(row()), m.stripe, U, "family_monthly");
  check("xem trước: số tiền trừ NGAY lấy từ hoá đơn xem trước của Stripe, tiền tệ viết thường", r.ok && r.dueNowCents === 1200 && r.creditCents === 0 && r.currency === "usd", J(r));
  check("xem trước: ngày gia hạn = kỳ kết thúc muộn nhất trong các dòng", r.ok && r.renewsOn === new Date(1_800_000_000 * 1000).toISOString(), J(r));
  check("xem trước: hỏi đúng item + giá mới + always_invoice; KHÔNG đổi gói, KHÔNG ghi DB", J(previews[0]) === J({ customer: "cus_1", subscription: "sub_1", subscription_details: { items: [{ id: "si_1", price: "price_family_m" }], proration_behavior: "always_invoice" } }) && m.log.update.length === 0 && applied.length === 0, J(previews));
  const down = await previewPlanChange(sbFor(row({ plan: "family" })), withPreview({}, { due: 0, total: -800 }).stripe, U, "individual_monthly");
  check("xem trước hạ gói: không trừ tiền, báo số tiền ghi có", down.ok && down.dueNowCents === 0 && down.creditCents === 800, J(down));
  const zero = await previewPlanChange(sbFor(row()), withPreview({}, { due: 0, total: 0 }).stripe, U, "family_monthly");
  check("xem trước: chênh lệch 0 → không trừ, không ghi có", zero.ok && zero.dueNowCents === 0 && zero.creditCents === 0, J(zero));
  const noLines = await previewPlanChange(sbFor(row()), withPreview({}, { lines: [] }).stripe, U, "family_monthly");
  check("xem trước: không có dòng nào → renewsOn null (UI dùng ngày hiện có)", noLines.ok && noLines.renewsOn === null, J(noLines));
  const same = await previewPlanChange(sbFor(row()), withPreview().stripe, U, "individual_monthly");
  check("xem trước dùng chung luật với đổi thật: đúng gói đang dùng → same_plan", same.ok === false && same.code === "same_plan", J(same));
  const canc = await previewPlanChange(sbFor(row({ cancel_at_period_end: true })), withPreview().stripe, U, "family_monthly");
  check("xem trước: đang lên lịch huỷ → cancelling", canc.ok === false && canc.code === "cancelling", J(canc));
  const other = await previewPlanChange(sbFor(row()), withPreview({ metaUser: OTHER }).stripe, U, "family_monthly");
  check("xem trước: gói Stripe của người khác → no_subscription", other.ok === false && other.code === "no_subscription", J(other));
  console.error = () => {};
  const boom = await previewPlanChange(sbFor(row()), withPreview({}, { throws: true }).stripe, U, "family_monthly");
  console.error = quiet;
  check("xem trước: Stripe lỗi → failed, không ném", boom.ok === false && boom.code === "failed", J(boom));
}
console.error = quiet;
check("mọi mã lỗi đều có thông báo", ["no_subscription", "payment_failed", "cancelling", "same_plan", "plan_missing", "failed"].every((c) => typeof CHANGE_PLAN_MESSAGES[c] === "string" && CHANGE_PLAN_MESSAGES[c].length > 10));

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
