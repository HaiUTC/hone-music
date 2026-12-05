// Bảng gói Stripe + chặn khoá live. Không cần mạng / .env.local. Chạy: node scripts/test-stripe-plans.mjs (Node >= 22.18)
import { PLAN_INFO, PLAN_KEYS, formatUsd, parsePlanKey, planFromLookupKey, planKeyOf, planName, priceCents } from "../src/use-cases/stripe-plans.ts";
import { checkStripeKey } from "../src/use-cases/stripe-key-guard.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

check("4 lookup_key đúng tên", PLAN_KEYS.join() === "individual_monthly,individual_yearly,family_monthly,family_yearly");
check("giá: Individual $12.9/tháng, $129/năm", priceCents("individual", "month") === 1290 && priceCents("individual", "year") === 12900);
check("giá: Family $24.9/tháng, $249/năm", priceCents("family", "month") === 2490 && priceCents("family", "year") === 24900);
check("trả theo năm = 10 tháng (2 tháng miễn phí)", ["individual", "family"].every((p) => PLAN_INFO[p].yearlyCents === PLAN_INFO[p].monthlyCents * 10));
check("số chỗ: Individual 1, Family 4", PLAN_INFO.individual.seats === 1 && PLAN_INFO.family.seats === 4);
check("planKeyOf ↔ planFromLookupKey khớp cho cả 4 gói", PLAN_KEYS.every((k) => { const p = planFromLookupKey(k); return p && planKeyOf(p.plan, p.interval) === k; }));
check("planFromLookupKey: monthly→month, yearly→year", planFromLookupKey("family_yearly")?.interval === "year" && planFromLookupKey("individual_monthly")?.interval === "month" && planFromLookupKey("family_monthly")?.plan === "family");
check("planFromLookupKey: lạ / rỗng / null / có rác → null", ["duo_monthly", "individual", "family_weekly", "", null, undefined, "xfamily_monthly", "family_monthly ", "FAMILY_MONTHLY"].every((k) => planFromLookupKey(k) === null));
check("parsePlanKey: chỉ nhận 4 khoá, không nhận kiểu khác", PLAN_KEYS.every((k) => parsePlanKey(k) === k) && [null, undefined, 5, {}, ["family_monthly"], "price_123", "__proto__"].every((v) => parsePlanKey(v) === null));
check("formatUsd", formatUsd(1290) === "$12.90" && formatUsd(12900) === "$129" && formatUsd(2490) === "$24.90" && formatUsd(1075) === "$10.75" && formatUsd(0) === "$0");
check("planName", planName("individual") === "Individual" && planName("family") === "Family" && planName("x") === "Premium" && planName(null) === "Premium");

// khoá Stripe: chỉ sandbox
check("khoá test → dùng được", checkStripeKey("sk_test_abc123", undefined) === null && checkStripeKey("rk_test_abc", undefined) === null);
check("khoá live bị chặn khi thiếu STRIPE_ALLOW_LIVE", !!checkStripeKey("sk_live_abc123", undefined) && !!checkStripeKey("rk_live_abc", "") && !!checkStripeKey("sk_live_abc", "0") && !!checkStripeKey("sk_live_abc", "true"));
check("khoá live chỉ qua khi STRIPE_ALLOW_LIVE=1", checkStripeKey("sk_live_abc123", "1") === null);
check("thiếu khoá / sai định dạng → lỗi", !!checkStripeKey(undefined, "1") && !!checkStripeKey("", "1") && !!checkStripeKey("pk_test_abc", "1") && !!checkStripeKey("whsec_abc", "1"));

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
