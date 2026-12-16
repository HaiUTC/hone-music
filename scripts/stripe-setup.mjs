// Tạo trên Stripe (TEST mode) 2 product + 4 price có lookup_key mà app tìm theo. Idempotent: chạy lại không tạo trùng.
// Alex chạy 1 lần: node --env-file=.env.local scripts/stripe-setup.mjs        (thêm --dry để chỉ xem, không tạo gì)
// Giá và lookup_key lấy từ src/use-cases/stripe-plans.ts → app và script luôn khớp.
import Stripe from "stripe";
import { PLAN_INFO, planKeyOf } from "../src/use-cases/stripe-plans.ts";
import { checkStripeKey } from "../src/use-cases/stripe-key-guard.ts";

const dry = process.argv.includes("--dry");
const bad = checkStripeKey(process.env.STRIPE_SECRET_KEY, process.env.STRIPE_ALLOW_LIVE);
if (bad) { console.error(`ERROR  ${bad}`); process.exit(1); }
if (!process.env.STRIPE_SECRET_KEY.includes("_test_") && !process.argv.includes("--yes-live")) {
  console.error("ERROR  Script này chỉ tạo giá ở TEST mode. Khoá live cần thêm cờ --yes-live (và STRIPE_ALLOW_LIVE=1)."); process.exit(1);
}
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const log = (s) => console.log(s);
let problems = 0;

// product: tìm theo metadata.hone_plan (không dùng search API vì nó chậm cập nhật)
const products = {};
const existing = await stripe.products.list({ active: true, limit: 100 });
for (const plan of Object.keys(PLAN_INFO)) {
  let p = existing.data.find((x) => x.metadata?.hone_plan === plan);
  if (p) log(`ok      product ${PLAN_INFO[plan].name}: ${p.id} (đã có)`);
  else if (dry) log(`THIẾU   product ${PLAN_INFO[plan].name} (--dry: không tạo)`);
  else {
    p = await stripe.products.create({ name: `Rhythm ${PLAN_INFO[plan].name}`, description: plan === "family" ? "Rhythm Premium for up to 4 people" : "Rhythm Premium for one person", metadata: { hone_plan: plan } });
    log(`TẠO     product ${PLAN_INFO[plan].name}: ${p.id}`);
  }
  products[plan] = p;
}

for (const plan of Object.keys(PLAN_INFO)) {
  for (const interval of ["month", "year"]) {
    const key = planKeyOf(plan, interval);
    const cents = interval === "month" ? PLAN_INFO[plan].monthlyCents : PLAN_INFO[plan].yearlyCents;
    const found = (await stripe.prices.list({ lookup_keys: [key], active: true, limit: 1 })).data[0];
    if (found) {
      const same = found.unit_amount === cents && found.currency === "usd" && found.recurring?.interval === interval;
      if (!same) { problems++; log(`LỆCH    price ${key}: ${found.id} có ${found.unit_amount} ${found.currency}/${found.recurring?.interval}, mong đợi ${cents} usd/${interval}. Price bất biến: lưu trữ nó trong Dashboard rồi chạy lại.`); }
      else log(`ok      price ${key}: ${found.id} (đã có)`);
    } else if (dry || !products[plan]) log(`THIẾU   price ${key} (${cents} usd/${interval})`);
    else {
      const price = await stripe.prices.create({ product: products[plan].id, currency: "usd", unit_amount: cents, recurring: { interval }, lookup_key: key, nickname: `${PLAN_INFO[plan].name} ${interval === "month" ? "monthly" : "yearly"}` });
      log(`TẠO     price ${key}: ${price.id} (${cents} usd/${interval})`);
    }
  }
}

// Customer Portal cần có cấu hình mặc định (Dashboard → Settings → Billing → Customer portal → Save), nếu không "Manage subscription" lỗi
const portal = await stripe.billingPortal.configurations.list({ is_default: true, limit: 1 });
if (portal.data.length) log("ok      Customer Portal: đã có cấu hình mặc định");
else { problems++; log("CẦN LÀM Customer Portal chưa có cấu hình mặc định: vào Dashboard (test mode) → Settings → Billing → Customer portal → bật huỷ gói + đổi gói + đổi thẻ → Save."); }

log(problems ? `\n${problems} việc cần xử lý thủ công (xem trên).` : "\nXong.");
process.exit(problems ? 1 : 0);
