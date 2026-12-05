import type Stripe from "stripe";

/** Các cửa vào Stripe Customer Portal từ các dòng trong tab Premium: quản lý chung / huỷ gói / đổi thẻ + địa chỉ thanh toán. */
export type PortalFlow = "manage" | "cancel" | "payment";
export const parsePortalFlow = (v: unknown): PortalFlow => (v === "cancel" || v === "payment" ? v : "manage");

export type PortalInput = { customer: string; returnUrl: string; flow: PortalFlow; subscriptionId?: string | null };

/** Tham số tạo phiên Portal. `cancel` cần id gói (thiếu → mở trang chung); `payment` mở thẳng màn đổi thẻ. */
export function portalParams({ customer, returnUrl, flow, subscriptionId }: PortalInput): Stripe.BillingPortal.SessionCreateParams {
  const base: Stripe.BillingPortal.SessionCreateParams = { customer, return_url: returnUrl };
  if (flow === "cancel" && subscriptionId) return { ...base, flow_data: { type: "subscription_cancel", subscription_cancel: { subscription: subscriptionId } } };
  if (flow === "payment") return { ...base, flow_data: { type: "payment_method_update" } };
  return base;
}

/**
 * Tạo phiên Portal và trả URL. Cấu hình Portal của tài khoản có thể không bật tính năng mà "deep link" cần (vd. huỷ gói) →
 * Stripe từ chối; khi đó mở trang Portal chung thay vì báo lỗi. Lỗi ở lần thử trang chung vẫn ném ra.
 */
export async function createPortalUrl(create: (p: Stripe.BillingPortal.SessionCreateParams) => Promise<{ url: string }>, input: PortalInput): Promise<string> {
  const params = portalParams(input);
  try { return (await create(params)).url; }
  catch (e) {
    if (!params.flow_data) throw e;
    return (await create(portalParams({ ...input, flow: "manage" }))).url;
  }
}
