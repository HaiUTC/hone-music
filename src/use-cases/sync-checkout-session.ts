import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { applySnapshot, saveBillingCustomer, type ApplyResult } from "@/use-cases/apply-stripe-event";
import { snapshotFromSubscription } from "@/use-cases/stripe-event-map";
import { planFromLookupKey } from "@/use-cases/stripe-plans";

/**
 * Khi user quay lại từ Stripe Checkout: lấy session → subscription và ghi gói NGAY (không chờ webhook) để thấy Premium liền.
 * Chỉ nhận session của chính user (client_reference_id do startCheckout đặt). Gọi sau `await connection()` vì dùng giờ hiện tại.
 * `eventAt` = bây giờ: trạng thái vừa lấy từ Stripe mới hơn mọi event đã phát trước đó → webhook đến muộn (event cũ) bị bỏ, không ghi đè.
 */
export async function syncFromCheckoutSession(svc: SupabaseClient, stripe: Stripe, sessionId: string, userId: string): Promise<ApplyResult> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return { applied: false, reason: "bad_session_id" };
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.client_reference_id !== userId) return { applied: false, reason: "not_your_session" };
  const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  if (session.mode !== "subscription" || !subId) return { applied: false, reason: "no_subscription" };
  const sub = await stripe.subscriptions.retrieve(subId);
  const snap = snapshotFromSubscription(sub, planFromLookupKey, new Date().toISOString());
  if (!snap) return { applied: false, reason: "unknown_plan" };
  await saveBillingCustomer(svc, userId, snap.customerId);
  return applySnapshot(svc, { ...snap, userId });
}
