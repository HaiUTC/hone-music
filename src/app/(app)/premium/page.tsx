import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { openPortal } from "@/app/(app)/premium/actions";
import FamilyManager, { LeaveFamilyButton } from "@/components/family-manager";
import PendingButton from "@/components/pending-button";
import PremiumPlans from "@/components/premium-plans";
import { stripe, stripeConfigured } from "@/infra/stripe";
import { supabaseServer } from "@/infra/supabase/server";
import { supabaseService } from "@/infra/supabase/service";
import { loginPath } from "@/use-cases/safe-next";
import { getBillingState, type OwnSubscription } from "@/use-cases/get-billing-state";
import { PAST_DUE_GRACE_MS, subscriptionGrantsPremium, subscriptionView } from "@/use-cases/premium-status";
import { formatUsd, planName, priceCents, type Interval, type Plan } from "@/use-cases/stripe-plans";
import { syncFromCheckoutSession } from "@/use-cases/sync-checkout-session";

const NOTICES: Record<string, string> = {
  not_configured: "Payments aren't set up yet. Please try again later.",
  plans_missing: "The plans haven't been created in Stripe yet. Please try again later.",
  no_customer: "You don't have a subscription to manage yet.",
  stripe_error: "Something went wrong talking to Stripe. You weren't charged — please try again.",
  bad_plan: "That plan isn't available.",
};

const date = (iso: string | null | number) => (iso == null ? "" : new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }));

function Banner({ tone, children }: { tone: "ok" | "info" | "warn"; children: React.ReactNode }) {
  const color = tone === "ok" ? "bg-brand/15 text-brand" : tone === "warn" ? "bg-red-500/15 text-red-300" : "bg-white/10";
  return <div role="status" className={`mb-6 rounded-lg px-4 py-3 text-sm font-bold ${color}`}>{children}</div>;
}

/** Thẻ gói đang có: tên gói, trạng thái (gia hạn / sẽ huỷ / thanh toán lỗi) + nút Manage subscription (Stripe Portal). */
function CurrentPlan({ own, now, hasCustomer }: { own: OwnSubscription; now: number; hasCustomer: boolean }) {
  const view = subscriptionView({ status: own.status, currentPeriodEnd: own.currentPeriodEnd, cancelAtPeriodEnd: own.cancelAtPeriodEnd }, now);
  const cents = priceCents(own.plan as Plan, own.interval as Interval);
  const line =
    view.kind === "renews" ? `Renews on ${date(own.currentPeriodEnd)}`
    : view.kind === "cancels" ? `Cancels on ${date(own.currentPeriodEnd)} — you keep Premium until then`
    : view.kind === "payment_failed" ? (view.premium ? `Payment failed — update your card to keep Premium (access ends ${date(new Date(own.currentPeriodEnd ?? 0).getTime() + PAST_DUE_GRACE_MS)})` : "Payment failed — your Premium has ended")
    : `Your ${planName(own.plan)} plan ended`;
  return (
    <section className="rounded-lg bg-elevated p-6">
      <p className="text-sm text-muted">Your plan</p>
      <h2 className="text-3xl font-black">{planName(own.plan)}</h2>
      <p className="mt-1 text-sm text-muted">{formatUsd(cents)} / {own.interval}</p>
      <p className={`mt-3 text-sm font-bold ${view.kind === "payment_failed" ? "text-red-300" : ""}`}>{line}</p>
      {hasCustomer && (
        <form action={openPortal} className="mt-5">
          <PendingButton pending="Opening…" className="rounded-full bg-white px-6 py-3 font-bold text-black hover:scale-105">Manage subscription</PendingButton>
        </form>
      )}
    </section>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/premium">["searchParams"] }) {
  await connection(); // dùng giờ hiện tại + session → chỉ chạy lúc có request thật
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect(loginPath("/premium"));

  // vừa quay lại từ Stripe Checkout: ghi gói ngay để thấy Premium liền, không chờ webhook
  const checkout = one(sp.checkout), sessionId = one(sp.session_id);
  if (checkout === "success" && sessionId && stripeConfigured()) {
    try { await syncFromCheckoutSession(supabaseService(), stripe(), sessionId, user.id); }
    catch (e) { console.error("[premium] sync checkout:", e instanceof Error ? e.message : e); } // webhook sẽ cập nhật sau
  }

  const state = await getBillingState(sb, user.id);
  const now = state.now;
  const own = state.own;
  const ownActive = !!own && subscriptionGrantsPremium(own.status, own.currentPeriodEnd, now);
  const ownView = own ? subscriptionView({ status: own.status, currentPeriodEnd: own.currentPeriodEnd, cancelAtPeriodEnd: own.cancelAtPeriodEnd }, now) : null;
  const showCurrentPlan = !!own && ownView?.kind !== "ended";
  const notice = NOTICES[one(sp.notice) ?? ""];

  return (
    <div className="mx-auto max-w-5xl p-6 pb-16">
      <h1 className="mb-6 text-4xl font-black tracking-tight">Premium</h1>
      {checkout === "success" && (state.premium
        ? <Banner tone="ok">Welcome to Premium! Your plan is active.</Banner>
        : <Banner tone="info">Payment received — your plan will show up in a few seconds. Refresh this page if it doesn&apos;t.</Banner>)}
      {checkout === "canceled" && <Banner tone="info">Checkout canceled — you weren&apos;t charged.</Banner>}
      {one(sp.joined) && <Banner tone="ok">You joined the Family plan — enjoy Premium!</Banner>}
      {notice && <Banner tone="warn">{notice}</Banner>}

      <div className="space-y-6">
        {showCurrentPlan && own && <CurrentPlan own={own} now={now} hasCustomer={state.hasCustomer} />}

        {state.family?.role === "member" && (
          <section className="rounded-lg bg-elevated p-6">
            <h2 className="text-xl font-black">You&apos;re on {state.family.ownerName}&apos;s Family plan</h2>
            <p className="mt-1 mb-4 text-sm text-muted">Premium is included while their Family plan is active.</p>
            <LeaveFamilyButton />
          </section>
        )}

        {state.family?.role === "owner" && (
          <FamilyManager members={state.family.members} invites={state.family.invites} seatsLeft={state.family.seatsLeft} canInvite={ownActive && own?.plan === "family"} />
        )}

        {/* chưa có gói còn dùng được và chưa có Premium từ nơi khác → bảng giá */}
        {!state.premium && !showCurrentPlan && <PremiumPlans />}
        {state.premium && !showCurrentPlan && !state.family && <p className="text-muted">Premium is included with your account.</p>}
      </div>
    </div>
  );
}

export const metadata = { title: "Premium", robots: { index: false } };

function Fallback() {
  return (
    <div className="mx-auto max-w-5xl animate-pulse space-y-6 p-6">
      <div className="h-10 w-48 rounded bg-white/10" />
      <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-80 rounded-lg bg-white/5" />)}</div>
    </div>
  );
}

export default function PremiumPage(props: PageProps<"/premium">) {
  return <Suspense fallback={<Fallback />}><Content searchParams={props.searchParams} /></Suspense>;
}
