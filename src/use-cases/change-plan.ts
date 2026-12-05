import type { SupabaseClient } from "@supabase/supabase-js";
import { applySnapshot } from "@/use-cases/apply-stripe-event";
import { snapshotFromSubscription, type SubLike } from "@/use-cases/stripe-event-map";
import { planFromLookupKey, type PlanKey } from "@/use-cases/stripe-plans";

/** Đổi gói NGAY TRONG APP cho người đã có gói đang chạy (Portal của tài khoản không bật "đổi gói"). Tính tiền theo tỉ lệ (proration) do Stripe lo. */
export type ChangePlanFail = "no_subscription" | "payment_failed" | "cancelling" | "same_plan" | "plan_missing" | "failed";
export type ChangePlanResult = { ok: true } | { ok: false; code: ChangePlanFail };

export const CHANGE_PLAN_MESSAGES: Record<ChangePlanFail, string> = {
  no_subscription: "You don't have an active plan to change.",
  payment_failed: "Your last payment failed. Update your card first, then switch plans.",
  cancelling: "Your plan is set to cancel. Resume it from Manage your subscription first.",
  same_plan: "You're already on that plan.",
  plan_missing: "That plan isn't available right now. Please try again later.",
  failed: "Couldn't change your plan. You weren't charged — please try again.",
};

export type PlanChanger = {
  subscriptions: {
    retrieve: (id: string) => Promise<SubLike & { items: { data: Array<{ id: string }> } }>;
    update: (id: string, p: { items: { id: string; price: string }[]; proration_behavior: "create_prorations" }) => Promise<SubLike>;
  };
  prices: { list: (p: { lookup_keys: string[]; active: boolean; limit: number }) => Promise<{ data: { id: string }[] }> };
};

export async function changePlan(svc: SupabaseClient, stripe: PlanChanger, userId: string, planKey: PlanKey, now: Date = new Date()): Promise<ChangePlanResult> {
  try {
    const row = await svc.from("subscriptions").select("plan,interval,status,cancel_at_period_end,stripe_subscription_id").eq("user_id", userId).maybeSingle();
    if (row.error) throw new Error(`subscriptions: ${row.error.message}`);
    const s = row.data as { plan: string; interval: string; status: string; cancel_at_period_end: boolean; stripe_subscription_id: string | null } | null;
    if (!s || !s.stripe_subscription_id) return { ok: false, code: "no_subscription" };
    if (s.status === "past_due") return { ok: false, code: "payment_failed" };
    if (s.status !== "active" && s.status !== "trialing") return { ok: false, code: "no_subscription" };
    if (s.cancel_at_period_end) return { ok: false, code: "cancelling" };
    const target = planFromLookupKey(planKey);
    if (!target) return { ok: false, code: "plan_missing" };
    if (target.plan === s.plan && target.interval === s.interval) return { ok: false, code: "same_plan" };

    const price = (await stripe.prices.list({ lookup_keys: [planKey], active: true, limit: 1 })).data[0];
    if (!price) return { ok: false, code: "plan_missing" };
    const sub = await stripe.subscriptions.retrieve(s.stripe_subscription_id);
    if (sub.metadata?.user_id !== userId) return { ok: false, code: "no_subscription" }; // gói này không phải của người đang gọi
    const item = sub.items.data[0];
    if (!item) throw new Error("subscription has no items");

    const updated = await stripe.subscriptions.update(sub.id, { items: [{ id: item.id, price: price.id }], proration_behavior: "create_prorations" });
    const snap = snapshotFromSubscription(updated, planFromLookupKey, now.toISOString());
    if (snap) await applySnapshot(svc, { ...snap, userId }); // ghi ngay để thấy gói mới liền; webhook đến sau (event cũ hơn) sẽ bị bỏ
    return { ok: true };
  } catch (e) {
    console.error("[changePlan]", e instanceof Error ? e.message : e);
    return { ok: false, code: "failed" };
  }
}
