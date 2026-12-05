import Stripe from "stripe";
import { checkStripeKey } from "@/use-cases/stripe-key-guard";

let client: Stripe | undefined;

/** Có khoá Stripe hợp lệ (không phải live bị chặn) để dùng không — UI dùng để báo "chưa cấu hình" thay vì ném lỗi. */
export const stripeConfigured = () => checkStripeKey(process.env.STRIPE_SECRET_KEY, process.env.STRIPE_ALLOW_LIVE) === null;

/** Client Stripe (server-only). Từ chối sk_live_… nếu thiếu STRIPE_ALLOW_LIVE=1. Dùng phiên bản API mặc định của SDK đã cài. */
export function stripe(): Stripe {
  const bad = checkStripeKey(process.env.STRIPE_SECRET_KEY, process.env.STRIPE_ALLOW_LIVE);
  if (bad) throw new Error(bad);
  return (client ??= new Stripe(process.env.STRIPE_SECRET_KEY!));
}
