// Hàm thuần: gói Stripe có cho Premium không. PHẢI khớp SQL `subscription_grants_premium` / `is_premium` (0008_billing.sql).
// `now` luôn truyền vào (ms) để test được và không gọi Date.now() lúc prerender.

/** past_due còn Premium thêm 3 ngày sau khi kỳ thanh toán kết thúc */
export const PAST_DUE_GRACE_MS = 3 * 24 * 60 * 60 * 1000;

export type PeriodEnd = string | number | Date | null | undefined;
export type SubState = { status: string; currentPeriodEnd?: PeriodEnd };
export type FamilyOwnerSub = SubState & { plan: string };

const toMs = (v: PeriodEnd): number | null => {
  if (v == null) return null;
  const ms = v instanceof Date ? v.getTime() : new Date(v).getTime();
  return Number.isNaN(ms) ? null : ms;
};

/** trialing / active → có; past_due → có nếu còn trong ân hạn; mọi trạng thái khác (canceled, unpaid, incomplete…) → không */
export function subscriptionGrantsPremium(status: string | null | undefined, periodEnd: PeriodEnd, now: number): boolean {
  if (status === "trialing" || status === "active") return true;
  if (status !== "past_due") return false;
  const end = toMs(periodEnd);
  return end !== null && end + PAST_DUE_GRACE_MS > now;
}

/** Admin luôn Premium; gói của mình hợp lệ; hoặc thành viên Family của chủ có gói `family` hợp lệ */
export function computeIsPremium(i: { isAdmin: boolean; own: SubState | null; familyOwner: FamilyOwnerSub | null; now: number }): boolean {
  if (i.isAdmin) return true;
  if (i.own && subscriptionGrantsPremium(i.own.status, i.own.currentPeriodEnd, i.now)) return true;
  const o = i.familyOwner;
  return !!o && o.plan === "family" && subscriptionGrantsPremium(o.status, o.currentPeriodEnd, i.now);
}

/** Trạng thái hiển thị ở tab Premium trong hồ sơ */
export type SubscriptionView =
  | { kind: "renews"; premium: true }
  | { kind: "cancels"; premium: true } // đã huỷ, vẫn Premium tới hết kỳ
  | { kind: "payment_failed"; premium: boolean } // past_due: còn Premium trong ân hạn
  | { kind: "ended"; premium: false };

export function subscriptionView(s: SubState & { cancelAtPeriodEnd?: boolean }, now: number): SubscriptionView {
  if (s.status === "past_due") return { kind: "payment_failed", premium: subscriptionGrantsPremium(s.status, s.currentPeriodEnd, now) };
  if (s.status === "active" || s.status === "trialing") return s.cancelAtPeriodEnd ? { kind: "cancels", premium: true } : { kind: "renews", premium: true };
  return { kind: "ended", premium: false };
}
