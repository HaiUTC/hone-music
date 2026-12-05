"use server";

import { redirect } from "next/navigation";
import { SITE_URL } from "@/infra/site";
import { stripe, stripeConfigured } from "@/infra/stripe";
import { supabaseServer } from "@/infra/supabase/server";
import { supabaseService } from "@/infra/supabase/service";
import { saveBillingCustomer } from "@/use-cases/apply-stripe-event";
import { loginPath } from "@/use-cases/safe-next";
import { parsePlanKey } from "@/use-cases/stripe-plans";

// Lỗi mong đợi → quay lại /premium?notice=<mã> (trang hiện chữ). `redirect()` ném ngoại lệ nên luôn gọi NGOÀI try/catch.
const back = (notice: string) => redirect(`/premium?notice=${notice}`);

async function currentUser() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect(loginPath("/premium"));
  return { sb, user };
}

/** Stripe customer của user: dùng cái đã lưu, chưa có thì tạo + lưu. */
async function customerIdFor(userId: string, email: string | undefined): Promise<string> {
  const svc = supabaseService();
  const existing = await svc.from("billing_customers").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
  if (existing.error) throw new Error(`billing_customers: ${existing.error.message}`);
  if (existing.data) return existing.data.stripe_customer_id as string;
  // idempotencyKey: bấm Upgrade hai tab cùng lúc vẫn chỉ ra một customer
  const customer = await stripe().customers.create({ email, metadata: { user_id: userId } }, { idempotencyKey: `hone-customer-${userId}` });
  await saveBillingCustomer(svc, userId, customer.id);
  const saved = await svc.from("billing_customers").select("stripe_customer_id").eq("user_id", userId).single();
  if (saved.error) throw new Error(`billing_customers: ${saved.error.message}`);
  return saved.data.stripe_customer_id as string;
}

/** Mở Stripe Customer Portal (đổi gói / huỷ / đổi thẻ / hoá đơn). */
async function portalUrl(customer: string): Promise<string> {
  const session = await stripe().billingPortal.sessions.create({ customer, return_url: `${SITE_URL}/premium` });
  return session.url;
}

/** Form action: bấm nút gói → Stripe Checkout (hosted). Đã có gói đang chạy thì chuyển sang Portal để đổi gói ở đó. Không dùng thử. */
export async function startCheckout(formData: FormData) {
  const planKey = parsePlanKey(formData.get("planKey"));
  if (!planKey) return back("bad_plan");
  const { sb, user } = await currentUser();
  if (!stripeConfigured()) return back("not_configured");

  const { data: sub } = await sb.from("subscriptions").select("status").eq("user_id", user.id).maybeSingle();
  const hasLiveSub = !!sub && ["trialing", "active", "past_due"].includes(sub.status as string);

  let url: string | null = null;
  let plansMissing = false;
  try {
    const customer = await customerIdFor(user.id, user.email);
    if (hasLiveSub) {
      url = await portalUrl(customer);
    } else {
      const prices = await stripe().prices.list({ lookup_keys: [planKey], active: true, limit: 1 });
      const price = prices.data[0];
      if (!price) {
        plansMissing = true; // chưa chạy scripts/stripe-setup.mjs
      } else {
        const session = await stripe().checkout.sessions.create({
          mode: "subscription",
          customer,
          line_items: [{ price: price.id, quantity: 1 }],
          client_reference_id: user.id,
          subscription_data: { metadata: { user_id: user.id } },
          success_url: `${SITE_URL}/premium?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${SITE_URL}/premium?checkout=canceled`,
          // Không hiện ô "Add promotion code" (Alex không dùng mã giảm giá). Muốn bật lại: allow_promotion_codes: true.
          allow_promotion_codes: false,
        });
        url = session.url;
      }
    }
  } catch (e) {
    console.error("[startCheckout]", e instanceof Error ? e.message : e);
    return back("stripe_error");
  }
  if (plansMissing) return back("plans_missing");
  if (!url) return back("stripe_error");
  redirect(url);
}

/** Form action: Manage subscription → Stripe Customer Portal. */
export async function openPortal() {
  const { sb, user } = await currentUser();
  if (!stripeConfigured()) return back("not_configured");
  const { data } = await sb.from("billing_customers").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
  if (!data) return back("no_customer");
  let url: string;
  try {
    url = await portalUrl(data.stripe_customer_id as string);
  } catch (e) {
    console.error("[openPortal]", e instanceof Error ? e.message : e);
    return back("stripe_error");
  }
  redirect(url);
}
