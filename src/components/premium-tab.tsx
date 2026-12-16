import Link from "next/link";
import { ArrowLeft, CreditCard, Crown, GearSix, Receipt, XCircle, ArrowCounterClockwise } from "@phosphor-icons/react/dist/ssr";
import { openPortal } from "@/app/(app)/billing/actions";
import BillingRow from "@/components/billing-row";
import FamilyManager, { LeaveFamilyButton } from "@/components/family-manager";
import PremiumPlans, { type CurrentPlan } from "@/components/premium-plans";
import { stripe, stripeConfigured } from "@/infra/stripe";
import { supabaseServer } from "@/infra/supabase/server";
import { supabaseService } from "@/infra/supabase/service";
import { parsePremiumView, premiumPath } from "@/use-cases/billing-paths";
import { CHANGE_PLAN_MESSAGES, type ChangePlanFail } from "@/use-cases/change-plan";
import { getBillingState, type OwnSubscription } from "@/use-cases/get-billing-state";
import { formatMoney, listInvoices } from "@/use-cases/list-invoices";
import { PAST_DUE_GRACE_MS, subscriptionGrantsPremium, subscriptionView } from "@/use-cases/premium-status";
import { formatUsd, planName, priceCents, type Interval, type Plan } from "@/use-cases/stripe-plans";
import { syncFromCheckoutSession } from "@/use-cases/sync-checkout-session";

const NOTICES: Record<string, string> = {
  not_configured: "Payments aren't set up yet. Please try again later.",
  plans_missing: "The plans haven't been created in Stripe yet. Please try again later.",
  no_customer: "You don't have a subscription to manage yet.",
  stripe_error: "Something went wrong talking to Stripe. You weren't charged — please try again.",
  bad_plan: "That plan isn't available.",
  already_subscribed: "You already have a plan. Use “Switch” to change it.",
};

const date = (v: string | null | number) => (v == null ? "" : new Date(v).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }));
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

function Banner({ tone, children }: { tone: "ok" | "info" | "warn"; children: React.ReactNode }) {
  const color = tone === "ok" ? "bg-brand/15 text-brand" : tone === "warn" ? "bg-red-500/15 text-red-300" : "bg-white/10";
  return <div role="status" className={`mb-6 rounded-lg px-4 py-3 text-sm font-bold ${color}`}>{children}</div>;
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-lg bg-elevated">
      <h2 className="px-4 pt-5 pb-2 text-xl font-black">{title}</h2>
      <div className="pb-2">{children}</div>
    </section>
  );
}

function BackLink({ userId, children }: { userId: string; children: React.ReactNode }) {
  return <Link href={premiumPath(userId)} className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-muted hover:text-white"><ArrowLeft size={16} weight="bold" />{children}</Link>;
}

/** Thẻ tóm tắt đầu tab: bạn đang ở gói nào và trạng thái (gia hạn / sẽ huỷ / thanh toán lỗi). */
function Summary({ own, now, ownerName, premium }: { own: OwnSubscription | null; now: number; ownerName: string | null; premium: boolean }) {
  const view = own ? subscriptionView({ status: own.status, currentPeriodEnd: own.currentPeriodEnd, cancelAtPeriodEnd: own.cancelAtPeriodEnd }, now) : null;
  let eyebrow = "Your plan", title = "Rhythm Free", sub = "Upgrade for licensed music, Autoplay, AI playlists, lyrics translation and the full Wrapped.", warn = false;
  if (own && view && view.kind !== "ended") {
    const cents = priceCents(own.plan as Plan, own.interval as Interval);
    title = `Premium ${planName(own.plan)}`;
    sub = `${formatUsd(cents)} / ${own.interval}`;
    eyebrow = view.kind === "renews" ? `Renews on ${date(own.currentPeriodEnd)}`
      : view.kind === "cancels" ? `Cancels on ${date(own.currentPeriodEnd)} — you keep Premium until then`
      : view.premium ? `Payment failed — update your card to keep Premium (access ends ${date(new Date(own.currentPeriodEnd ?? 0).getTime() + PAST_DUE_GRACE_MS)})` : "Payment failed — your Premium has ended";
    warn = view.kind === "payment_failed";
  } else if (ownerName) {
    title = "Premium Family"; eyebrow = `Included in ${ownerName}'s Family plan`; sub = "Premium stays on while their plan is active.";
  } else if (premium) {
    title = "Premium"; eyebrow = "Included with your account"; sub = "Nothing to pay.";
  } else if (own) {
    sub = `Your ${planName(own.plan)} plan ended on ${date(own.currentPeriodEnd)}. Pick a plan to get Premium back.`;
  }
  return (
    <section className={`mb-6 rounded-lg p-6 ${premium ? "bg-gradient-to-br from-brand/40 via-elevated to-elevated" : "bg-elevated"}`}>
      <p className={`text-sm font-bold ${warn ? "text-red-300" : premium ? "" : "text-muted"}`}>{eyebrow}</p>
      <h2 className="my-1 text-4xl font-black">{title}</h2>
      <p className="text-sm text-muted">{sub}</p>
    </section>
  );
}

/** Tab Premium trong hồ sơ của chính người dùng (Server Component): tổng quan / bảng gói / lịch sử thanh toán. Gọi sau `await connection()`. */
export default async function PremiumTab({ userId, searchParams }: { userId: string; searchParams: Record<string, string | string[] | undefined> }) {
  const sb = await supabaseServer();
  const view = parsePremiumView(searchParams.view);

  // vừa quay lại từ Stripe Checkout: ghi gói ngay để thấy Premium liền, không chờ webhook
  const checkout = one(searchParams.checkout), sessionId = one(searchParams.session_id);
  if (checkout === "success" && sessionId && stripeConfigured()) {
    try { await syncFromCheckoutSession(supabaseService(), stripe(), sessionId, userId); }
    catch (e) { console.error("[premium] sync checkout:", e instanceof Error ? e.message : e); } // webhook sẽ cập nhật sau
  }

  const state = await getBillingState(sb, userId);
  const { now, own } = state;
  const ownLive = !!own && subscriptionGrantsPremium(own.status, own.currentPeriodEnd, now);
  const ownView = own ? subscriptionView({ status: own.status, currentPeriodEnd: own.currentPeriodEnd, cancelAtPeriodEnd: own.cancelAtPeriodEnd }, now) : null;
  const running = !!own && (own.status === "active" || own.status === "trialing" || own.status === "past_due") && ownView?.kind !== "ended";
  const familyMembers = state.family?.role === "owner" ? state.family.members.length : 0;

  const changeError = one(searchParams.change_error) as ChangePlanFail | undefined;
  const notice = NOTICES[one(searchParams.notice) ?? ""] ?? (changeError ? CHANGE_PLAN_MESSAGES[changeError] : undefined);
  const banners = (
    <>
      {checkout === "success" && (state.premium
        ? <Banner tone="ok">Welcome to Premium! Your plan is active.</Banner>
        : <Banner tone="info">Payment received — your plan will show up in a few seconds. Refresh this page if it doesn&apos;t.</Banner>)}
      {checkout === "canceled" && <Banner tone="info">Checkout canceled — you weren&apos;t charged.</Banner>}
      {one(searchParams.joined) && <Banner tone="ok">You joined the Family plan — enjoy Premium!</Banner>}
      {one(searchParams.changed) && <Banner tone="ok">Your plan was updated.</Banner>}
      {notice && <Banner tone="warn">{notice}</Banner>}
    </>
  );

  if (view === "plans") {
    const blocked = !running ? undefined : ownView?.kind === "payment_failed" ? CHANGE_PLAN_MESSAGES.payment_failed : ownView?.kind === "cancels" ? CHANGE_PLAN_MESSAGES.cancelling : undefined;
    const current: CurrentPlan | undefined = running && own ? { plan: own.plan as Plan, interval: own.interval as Interval, blocked, familyMembers, renewsOn: own.currentPeriodEnd } : undefined;
    return (
      <div className="px-4 pb-10 md:px-6">
        <BackLink userId={userId}>Back to Premium</BackLink>
        <h2 className="mb-6 text-3xl font-black">{current ? "Switch plan" : "Available subscriptions"}</h2>
        {banners}
        <PremiumPlans current={current} />
      </div>
    );
  }

  if (view === "history") {
    let customerId: string | null = null;
    if (state.hasCustomer) {
      const { data } = await supabaseService().from("billing_customers").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
      customerId = (data?.stripe_customer_id as string | undefined) ?? null;
    }
    const invoices = customerId && stripeConfigured() ? await listInvoices(stripe(), customerId) : [];
    return (
      <div className="max-w-3xl px-4 pb-10 md:px-6">
        <BackLink userId={userId}>Back to Premium</BackLink>
        <h2 className="mb-6 text-3xl font-black">Payment history</h2>
        {invoices === null ? <p className="text-muted">Couldn&apos;t load your payment history right now. Please try again later.</p>
          : invoices.length === 0 ? <p className="text-muted">No payments yet.</p>
          : (
            <ul className="divide-y divide-white/5 rounded-lg bg-elevated">
              {invoices.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 text-sm">
                  <span className="w-28 shrink-0 text-muted">{date(i.date)}</span>
                  <span className="min-w-0 flex-1 truncate">{i.description}</span>
                  <span className="font-bold">{formatMoney(i.amountCents, i.currency)}</span>
                  <span className={`w-16 text-center text-xs font-bold ${i.status === "Paid" ? "text-brand" : i.status === "Void" ? "text-muted" : "text-red-300"}`}>{i.status}</span>
                  <span className="flex w-24 justify-end gap-3">
                    {i.url && <a href={i.url} target="_blank" rel="noopener noreferrer" className="font-bold hover:underline">View</a>}
                    {i.pdf && <a href={i.pdf} target="_blank" rel="noopener noreferrer" className="font-bold hover:underline">PDF</a>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        <p className="mt-4 text-xs text-muted">Showing your latest invoices. Receipts open on Stripe.</p>
      </div>
    );
  }

  const ownerName = state.family?.role === "member" ? state.family.ownerName : null;
  const cancelling = ownView?.kind === "cancels";
  return (
    <div className="max-w-3xl px-4 pb-10 md:px-6">
      {banners}
      <Summary own={own} now={now} ownerName={ownerName} premium={state.premium} />
      <div className="space-y-6">
        <Card title="Your Premium">
          <BillingRow href={premiumPath(userId, { view: "plans" })} icon={<Crown size={22} />} label="Available subscriptions"
            hint={running ? "Switch between Individual and Family, monthly or yearly" : "Compare Free, Individual and Family"} />
          {state.hasCustomer && <BillingRow action={openPortal} fields={{ flow: "manage" }} icon={<GearSix size={22} />} label="Manage your subscription" hint="Plan details, billing address and invoices" />}
          {running && ownLive && cancelling && <BillingRow action={openPortal} fields={{ flow: "manage" }} icon={<ArrowCounterClockwise size={22} />} label="Resume subscription" hint={`Scheduled to cancel on ${date(own?.currentPeriodEnd ?? null)}`} />}
          {running && !cancelling && <BillingRow action={openPortal} fields={{ flow: "cancel" }} icon={<XCircle size={22} />} label="Cancel subscription" hint="You keep Premium until the end of the period you paid for" danger />}
        </Card>

        {state.hasCustomer && (
          <Card title="Payment">
            <BillingRow href={premiumPath(userId, { view: "history" })} icon={<Receipt size={22} />} label="Payment history" hint="Invoices and receipts" />
            <BillingRow action={openPortal} fields={{ flow: "payment" }} icon={<CreditCard size={22} />} label="Payment methods and billing" hint="Update your card and billing details" />
          </Card>
        )}

        {state.family?.role === "member" && (
          <section className="rounded-lg bg-elevated p-6">
            <h2 className="text-xl font-black">You&apos;re on {state.family.ownerName}&apos;s Family plan</h2>
            <p className="mt-1 mb-4 text-sm text-muted">Premium is included while their Family plan is active.</p>
            <LeaveFamilyButton />
          </section>
        )}
        {state.family?.role === "owner" && (
          <FamilyManager members={state.family.members} invites={state.family.invites} seatsLeft={state.family.seatsLeft} canInvite={ownLive && own?.plan === "family"} />
        )}
      </div>
    </div>
  );
}
