// Logic Premium thuần (khớp SQL is_premium). Không cần mạng / .env.local. Chạy: node scripts/test-premium-status.mjs (Node >= 22.18)
import { PAST_DUE_GRACE_MS as G, computeIsPremium, subscriptionGrantsPremium as grants, subscriptionView } from "../src/use-cases/premium-status.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const now = Date.UTC(2026, 11, 5, 12, 0, 0), DAY = 86_400_000;
const iso = (ms) => new Date(ms).toISOString();

check("ân hạn = đúng 3 ngày", G === 3 * DAY);
check("active / trialing → Premium (kể cả không có kỳ)", grants("active", null, now) && grants("trialing", undefined, now) && grants("active", iso(now - 40 * DAY), now));
check("canceled / unpaid / incomplete / incomplete_expired / paused / lạ / null → không", ["canceled", "unpaid", "incomplete", "incomplete_expired", "paused", "weird", "", null, undefined].every((s) => !grants(s, iso(now + 30 * DAY), now)));
check("past_due vừa hết kỳ 1 ngày → còn Premium (ân hạn)", grants("past_due", iso(now - DAY), now));
check("past_due chưa tới hạn (kỳ ở tương lai) → còn Premium", grants("past_due", iso(now + DAY), now));
check("past_due hết kỳ 3 ngày trừ 1 giây → còn", grants("past_due", iso(now - G + 1000), now));
check("past_due đúng 3 ngày → hết (biên: không còn)", !grants("past_due", iso(now - G), now));
check("past_due quá 4 ngày → không", !grants("past_due", iso(now - 4 * DAY), now));
check("past_due không có kỳ / kỳ rác → không (đóng khi thiếu dữ liệu)", !grants("past_due", null, now) && !grants("past_due", undefined, now) && !grants("past_due", "not-a-date", now));
check("kỳ nhận Date / số ms / chuỗi ISO", grants("past_due", new Date(now - DAY), now) && grants("past_due", now - DAY, now) && grants("past_due", iso(now - DAY), now));

const fam = (status, end) => ({ plan: "family", status, currentPeriodEnd: end });
check("admin luôn Premium, không cần gói", computeIsPremium({ isAdmin: true, own: null, familyOwner: null, now }));
check("không gói, không gia đình → không", !computeIsPremium({ isAdmin: false, own: null, familyOwner: null, now }));
check("gói của mình active → có", computeIsPremium({ isAdmin: false, own: { status: "active" }, familyOwner: null, now }));
check("gói của mình canceled → không", !computeIsPremium({ isAdmin: false, own: { status: "canceled" }, familyOwner: null, now }));
check("thành viên Family: chủ family active → có", computeIsPremium({ isAdmin: false, own: null, familyOwner: fam("active", iso(now + DAY)), now }));
check("thành viên Family: chủ mất gói (canceled) → tự mất Premium", !computeIsPremium({ isAdmin: false, own: null, familyOwner: fam("canceled", iso(now - DAY)), now }));
check("thành viên Family: chủ hạ xuống Individual → mất Premium", !computeIsPremium({ isAdmin: false, own: null, familyOwner: { plan: "individual", status: "active" }, now }));
check("thành viên Family: chủ past_due trong ân hạn → còn; quá ân hạn → mất", computeIsPremium({ isAdmin: false, own: null, familyOwner: fam("past_due", iso(now - DAY)), now }) && !computeIsPremium({ isAdmin: false, own: null, familyOwner: fam("past_due", iso(now - 5 * DAY)), now }));
check("gói riêng hết hạn nhưng chủ Family còn → vẫn Premium", computeIsPremium({ isAdmin: false, own: { status: "canceled" }, familyOwner: fam("active"), now }));

check("view: active → renews", subscriptionView({ status: "active", currentPeriodEnd: iso(now + DAY) }, now).kind === "renews");
check("view: active + cancel_at_period_end → cancels, vẫn Premium", (() => { const v = subscriptionView({ status: "active", cancelAtPeriodEnd: true }, now); return v.kind === "cancels" && v.premium; })());
check("view: past_due trong ân hạn → payment_failed + premium; quá ân hạn → payment_failed + không", subscriptionView({ status: "past_due", currentPeriodEnd: iso(now - DAY) }, now).premium === true && subscriptionView({ status: "past_due", currentPeriodEnd: iso(now - 9 * DAY) }, now).premium === false);
check("view: canceled → ended, không Premium", (() => { const v = subscriptionView({ status: "canceled" }, now); return v.kind === "ended" && !v.premium; })());

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
