import type { SupabaseClient } from "@supabase/supabase-js";
import { mapStripeEvent, snapshotFromSubscription, type EventLike, type Snapshot, type SubLike } from "@/use-cases/stripe-event-map";
import { planFromLookupKey } from "@/use-cases/stripe-plans";

export type ApplyResult = { applied: boolean; reason?: string };
export type ApplyDeps = { getSubscription: (id: string) => Promise<SubLike> };

/** Gắn customer ↔ user (idempotent). Trùng khoá (đã có) thì bỏ qua. */
export async function saveBillingCustomer(svc: SupabaseClient, userId: string, customerId: string) {
  const { error } = await svc.from("billing_customers").upsert({ user_id: userId, stripe_customer_id: customerId }, { onConflict: "user_id", ignoreDuplicates: true });
  if (error && error.code !== "23505") throw new Error(`billing_customers: ${error.message}`);
}

/** Tìm user: metadata.user_id trước, dự phòng tra theo Stripe customer. null = không phải user của hone. */
async function resolveUser(svc: SupabaseClient, snap: Pick<Snapshot, "userId" | "customerId">): Promise<string | null> {
  if (snap.userId) return snap.userId;
  const { data, error } = await svc.from("billing_customers").select("user_id").eq("stripe_customer_id", snap.customerId).maybeSingle();
  if (error) throw new Error(`billing_customers: ${error.message}`);
  return (data?.user_id as string | undefined) ?? null;
}

/** Ghi snapshot gói qua RPC nguyên tử (bỏ event cũ / event của gói cũ — xem apply_subscription_snapshot trong 0008). */
export async function applySnapshot(svc: SupabaseClient, snap: Snapshot): Promise<ApplyResult> {
  const userId = await resolveUser(svc, snap);
  if (!userId) return { applied: false, reason: "no_user" };
  const { data, error } = await svc.rpc("apply_subscription_snapshot", {
    p_user: userId, p_plan: snap.plan, p_interval: snap.interval, p_status: snap.status, p_period_end: snap.currentPeriodEnd,
    p_cancel_at_period_end: snap.cancelAtPeriodEnd, p_sub_id: snap.subscriptionId, p_event_at: snap.eventAt,
  });
  if (error) {
    if (error.code === "23503") return { applied: false, reason: "user_gone" }; // user đã bị xoá: thử lại cũng vô ích
    throw new Error(`apply_subscription_snapshot: ${error.message}`);
  }
  return data ? { applied: true } : { applied: false, reason: "stale" };
}

/** Xử lý một event Stripe đã xác thực chữ ký. Ném lỗi khi lỗi tạm (route trả 500 → Stripe thử lại). */
export async function applyStripeEvent(svc: SupabaseClient, event: EventLike, deps: ApplyDeps): Promise<ApplyResult> {
  const action = mapStripeEvent(event, planFromLookupKey);
  switch (action.kind) {
    case "snapshot":
      return applySnapshot(svc, action.snapshot);
    case "checkout": {
      const snap = snapshotFromSubscription(await deps.getSubscription(action.subscriptionId), planFromLookupKey, action.eventAt);
      if (!snap) return { applied: false, reason: "unknown_plan" };
      const userId = action.userId ?? snap.userId; // client_reference_id do server đặt khi tạo session → đáng tin hơn
      if (userId && action.customerId) await saveBillingCustomer(svc, userId, action.customerId);
      return applySnapshot(svc, { ...snap, userId });
    }
    case "log":
      console.warn(`[stripe] ${action.note} (${event.id})`);
      return { applied: false, reason: "logged" };
    case "ignore":
      return { applied: false, reason: action.reason };
  }
}
