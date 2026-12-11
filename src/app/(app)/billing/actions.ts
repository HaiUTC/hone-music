"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { SITE_URL } from "@/infra/site";
import { stripe, stripeConfigured } from "@/infra/stripe";
import { supabaseServer } from "@/infra/supabase/server";
import { supabaseService } from "@/infra/supabase/service";
import { saveBillingCustomer } from "@/use-cases/apply-stripe-event";
import { premiumPath } from "@/use-cases/billing-paths";
import { changePlan, previewPlanChange, type PlanPreview } from "@/use-cases/change-plan";
import { createPortalUrl, parsePortalFlow } from "@/use-cases/portal-session";
import { loginPath } from "@/use-cases/safe-next";
import { parsePlanKey } from "@/use-cases/stripe-plans";

// Mọi thao tác billing nằm trong tab Premium của hồ sơ (/user/<id>?tab=premium). Lỗi mong đợi → quay lại đó kèm `notice=<mã>`.
// `redirect()` ném ngoại lệ nên luôn gọi NGOÀI try/catch.
const back = (userId: string, params: Record<string, string>) => redirect(premiumPath(userId, params));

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

/** Form action: bấm nút gói → Stripe Checkout (hosted), chỉ cho người CHƯA có gói đang chạy (đã có thì đổi gói bằng `switchPlan`). Không dùng thử. */
export async function startCheckout(formData: FormData) {
  const planKey = parsePlanKey(formData.get("planKey"));
  const { sb, user } = await currentUser();
  if (!planKey) return back(user.id, { view: "plans", notice: "bad_plan" });
  if (!stripeConfigured()) return back(user.id, { view: "plans", notice: "not_configured" });

  const { data: sub } = await sb.from("subscriptions").select("status").eq("user_id", user.id).maybeSingle();
  if (sub && ["trialing", "active", "past_due"].includes(sub.status as string)) return back(user.id, { view: "plans", notice: "already_subscribed" });

  let url: string | null = null;
  let plansMissing = false;
  try {
    const customer = await customerIdFor(user.id, user.email);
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
        // {CHECKOUT_SESSION_ID} phải để nguyên dấu ngoặc (Stripe tự thay) → ghép tay, không qua URLSearchParams
        success_url: `${SITE_URL}${premiumPath(user.id, { checkout: "success" })}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${SITE_URL}${premiumPath(user.id, { view: "plans", checkout: "canceled" })}`,
        // Không hiện ô "Add promotion code" (Alex không dùng mã giảm giá). Muốn bật lại: allow_promotion_codes: true.
        allow_promotion_codes: false,
      });
      url = session.url;
    }
  } catch (e) {
    console.error("[startCheckout]", e instanceof Error ? e.message : e);
    return back(user.id, { view: "plans", notice: "stripe_error" });
  }
  if (plansMissing) return back(user.id, { view: "plans", notice: "plans_missing" });
  if (!url) return back(user.id, { view: "plans", notice: "stripe_error" });
  redirect(url);
}

/** Form action: đổi gói ngay trong app (Individual ↔ Family, tháng ↔ năm) cho người đã có gói đang chạy. */
export async function switchPlan(formData: FormData) {
  const planKey = parsePlanKey(formData.get("planKey"));
  const { user } = await currentUser();
  if (!planKey) return back(user.id, { view: "plans", notice: "bad_plan" });
  if (!stripeConfigured()) return back(user.id, { view: "plans", notice: "not_configured" });
  const result = await changePlan(supabaseService(), stripe(), user.id, planKey);
  if (!result.ok) return back(user.id, { view: "plans", change_error: result.code });
  revalidatePath("/", "layout"); // Premium của chính họ (và cả gia đình nếu có) đổi
  return back(user.id, { changed: "1" });
}

/** Cho hộp xác nhận đổi gói: số tiền sẽ bị trừ ngay / được ghi có + ngày gia hạn tiếp theo. Chỉ đọc, không đổi gì. */
export async function previewPlanSwitch(rawPlanKey: string): Promise<PlanPreview> {
  const planKey = parsePlanKey(rawPlanKey);
  const { user } = await currentUser();
  if (!planKey) return { ok: false, code: "plan_missing" };
  if (!stripeConfigured()) return { ok: false, code: "failed" };
  return previewPlanChange(supabaseService(), stripe(), user.id, planKey);
}

/** Form action: mở Stripe Customer Portal. `flow` = manage (chung) | cancel (thẳng màn huỷ gói) | payment (thẳng màn đổi thẻ + địa chỉ). */
export async function openPortal(formData: FormData) {
  const flow = parsePortalFlow(formData.get("flow"));
  const { user } = await currentUser();
  if (!stripeConfigured()) return back(user.id, { notice: "not_configured" });
  const svc = supabaseService();
  const [cust, sub] = await Promise.all([
    svc.from("billing_customers").select("stripe_customer_id").eq("user_id", user.id).maybeSingle(),
    svc.from("subscriptions").select("stripe_subscription_id").eq("user_id", user.id).maybeSingle(),
  ]);
  if (!cust.data) return back(user.id, { notice: "no_customer" });
  let url: string;
  try {
    url = await createPortalUrl((p) => stripe().billingPortal.sessions.create(p), {
      customer: cust.data.stripe_customer_id as string,
      returnUrl: `${SITE_URL}${premiumPath(user.id)}`,
      flow,
      subscriptionId: (sub.data?.stripe_subscription_id as string | null | undefined) ?? null,
    });
  } catch (e) {
    console.error("[openPortal]", e instanceof Error ? e.message : e);
    return back(user.id, { notice: "stripe_error" });
  }
  redirect(url);
}
