// Event Stripe → hành động của hone. Hàm thuần (không DB / mạng) nên test được bằng object giả.
// Dùng kiểu "cấu trúc" tối thiểu thay vì Stripe.Subscription để test dựng dữ liệu dễ; Stripe.Event thật vẫn gán vừa.
// `planOf` truyền vào (planFromLookupKey) để file này không import module nội bộ khác (Node test chạy được thẳng TS).

import type { Interval, Plan } from "@/use-cases/stripe-plans"; // chỉ kiểu → Node bỏ khi chạy test

export type SubLike = {
  id: string;
  status: string;
  customer: string | { id: string };
  cancel_at_period_end: boolean;
  /** Stripe mới lập lịch huỷ bằng `cancel_at` (giây epoch, = cuối kỳ khi huỷ qua Customer Portal) và để cancel_at_period_end = false → phải đọc cả hai. */
  cancel_at?: number | null;
  metadata?: Record<string, string> | null;
  // API Stripe mới: kỳ thanh toán nằm ở từng item; bản cũ có current_period_end ngay trên subscription → đọc cả hai
  current_period_end?: number;
  items: { data: Array<{ current_period_end?: number; price?: { lookup_key?: string | null } | null }> };
};

export type EventLike = { id: string; type: string; created: number; data: { object: unknown } };

export type Snapshot = {
  userId: string | null; // metadata.user_id (có thể thiếu → tra theo customer)
  customerId: string;
  subscriptionId: string;
  plan: Plan;
  interval: Interval;
  status: string;
  currentPeriodEnd: string | null; // ISO
  cancelAtPeriodEnd: boolean;
  eventAt: string; // ISO — thời điểm event, để bỏ event cũ đến muộn
};

export type EventAction =
  | { kind: "snapshot"; snapshot: Snapshot }
  | { kind: "checkout"; sessionId: string; subscriptionId: string; customerId: string | null; userId: string | null; eventAt: string }
  | { kind: "log"; note: string }
  | { kind: "ignore"; reason: string };

export type PlanOf = (lookupKey: string | null | undefined) => { plan: Plan; interval: Interval } | null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const asUserId = (v: unknown): string | null => (typeof v === "string" && UUID.test(v) ? v : null);
const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id ?? null);
const iso = (sec: number) => new Date(sec * 1000).toISOString();

/** Kỳ hiện tại kết thúc lúc nào (ISO). Ưu tiên item đầu tiên, dự phòng trên subscription. */
export function periodEndOf(sub: SubLike): string | null {
  const sec = sub.items?.data?.[0]?.current_period_end ?? sub.current_period_end;
  return typeof sec === "number" ? iso(sec) : null;
}

/**
 * Gói đã được lên lịch huỷ (vẫn dùng được tới hết kỳ)? Đúng khi cancel_at_period_end = true HOẶC cancel_at là thời điểm còn ở tương lai
 * so với lúc event xảy ra (cancel_at đã qua = gói đã kết thúc, trạng thái canceled lo phần đó).
 */
export function willCancel(sub: Pick<SubLike, "cancel_at_period_end" | "cancel_at">, eventAt: string): boolean {
  if (sub.cancel_at_period_end) return true;
  return typeof sub.cancel_at === "number" && sub.cancel_at * 1000 > Date.parse(eventAt);
}

/** Subscription Stripe → hàng `subscriptions`. null nếu không phải gói của hone (lookup_key lạ). */
export function snapshotFromSubscription(sub: SubLike, planOf: PlanOf, eventAt: string): Snapshot | null {
  const p = planOf(sub.items?.data?.[0]?.price?.lookup_key);
  const customerId = idOf(sub.customer);
  if (!p || !customerId) return null;
  return {
    userId: asUserId(sub.metadata?.user_id),
    customerId,
    subscriptionId: sub.id,
    plan: p.plan,
    interval: p.interval,
    status: sub.status,
    currentPeriodEnd: periodEndOf(sub),
    cancelAtPeriodEnd: willCancel(sub, eventAt),
    eventAt,
  };
}

export function mapStripeEvent(event: EventLike, planOf: PlanOf): EventAction {
  const eventAt = iso(event.created);
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const snapshot = snapshotFromSubscription(event.data.object as SubLike, planOf, eventAt);
      return snapshot ? { kind: "snapshot", snapshot } : { kind: "ignore", reason: "unknown_plan" };
    }
    case "checkout.session.completed": {
      const s = event.data.object as { id: string; mode?: string; subscription?: string | { id: string } | null; customer?: string | { id: string } | null; client_reference_id?: string | null };
      const subscriptionId = idOf(s.subscription);
      if (s.mode !== "subscription" || !subscriptionId) return { kind: "ignore", reason: "not_subscription_checkout" };
      return { kind: "checkout", sessionId: s.id, subscriptionId, customerId: idOf(s.customer), userId: asUserId(s.client_reference_id), eventAt };
    }
    case "invoice.payment_failed":
      // trạng thái (past_due) đến từ customer.subscription.updated; ở đây chỉ ghi log
      return { kind: "log", note: "invoice.payment_failed" };
    default:
      return { kind: "ignore", reason: "unhandled_type" };
  }
}
