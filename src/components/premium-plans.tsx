"use client";

import { useState } from "react";
import { Check } from "@phosphor-icons/react/dist/ssr";
import { startCheckout } from "@/app/(app)/billing/actions";
import PendingButton from "@/components/pending-button";
import SwitchPlanModal from "@/components/switch-plan-modal";
import { formatUsd, PLAN_INFO, planKeyOf, priceCents, type Interval, type Plan } from "@/use-cases/stripe-plans";

const FREE = ["Millions of songs, playlists and artists", "Smart search (by meaning, lyrics, typos)", "Release Radar", "Song menu and drag-and-drop queue", "About this song", "Wrapped (short version)"];
const PREMIUM = ["Licensed music — Premium only", "Autoplay, mood queue, Daily Mix, AI Playlist, Blend", "Full-screen lyrics and lyrics translation", "Full Wrapped"];

/** Gói đang dùng (chỉ truyền khi có gói đang chạy): thẻ đó đánh dấu "Your plan", các thẻ khác thành nút "Switch to…". `blocked` = lý do chưa đổi được (hiện thay nút). */
export type CurrentPlan = { plan: Plan; interval: Interval; blocked?: string; familyMembers?: number; renewsOn?: string | null };

/** Thẻ giá Free / Individual / Family + công tắc Monthly / Yearly. Chưa có gói: nút mua → Stripe Checkout (`startCheckout`). Đã có gói: Free ẩn, nút đổi gói tại chỗ (`switchPlan`). */
export default function PremiumPlans({ current }: { current?: CurrentPlan }) {
  const [interval, setInterval] = useState<Interval>(current?.interval ?? "month");
  return (
    <div>
      <div role="group" aria-label="Billing period" className="mx-auto mb-8 flex w-fit items-center gap-1 rounded-full bg-elevated p-1 text-sm font-bold">
        {(["month", "year"] as const).map((v) => (
          <button key={v} aria-pressed={interval === v} onClick={() => setInterval(v)}
            className={`rounded-full px-5 py-2 ${interval === v ? "bg-white text-black" : "text-muted hover:text-white"}`}>
            {v === "month" ? "Monthly" : "Yearly"}
            {v === "year" && <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${interval === v ? "bg-brand" : "bg-white/10 text-brand"}`}>2 months free</span>}
          </button>
        ))}
      </div>
      <div className={`grid gap-4 ${current ? "mx-auto max-w-3xl md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3"}`}>
        {!current && (
          <div className="flex flex-col rounded-lg bg-elevated p-6">
            <h2 className="text-xl font-black">Free</h2>
            <p className="mt-2 text-3xl font-black">$0</p>
            <p className="text-sm text-muted">Forever</p>
            <List items={FREE} className="mt-6" />
          </div>
        )}
        {(["individual", "family"] as const).map((plan) => <PlanCard key={plan} plan={plan} interval={interval} current={current} />)}
      </div>
      {current && <p className="mt-4 text-center text-xs text-muted">Switching takes effect right away. We&apos;ll show you exactly what you&apos;ll pay and ask you to confirm first.</p>}
    </div>
  );
}

function PlanCard({ plan, interval, current }: { plan: Plan; interval: Interval; current?: CurrentPlan }) {
  const [confirming, setConfirming] = useState(false);
  const info = PLAN_INFO[plan];
  const cents = priceCents(plan, interval);
  const mine = current?.plan === plan && current.interval === interval;
  const losesMembers = !!current && current.plan === "family" && plan !== "family" && (current.familyMembers ?? 0) > 0;
  return (
    <div className={`flex flex-col rounded-lg bg-elevated p-6 ${mine ? "ring-2 ring-white" : plan === "family" ? "ring-1 ring-brand/60" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-black">{info.name}</h2>
        {current?.plan === plan && <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-black">{mine ? "Your plan" : `You're on ${current.interval === "year" ? "yearly" : "monthly"}`}</span>}
      </div>
      <p className="mt-2 text-3xl font-black">{formatUsd(cents)}<span className="text-base font-normal text-muted"> / {interval}</span></p>
      <p className="text-sm text-muted">{interval === "year" ? `About ${formatUsd(Math.round(cents / 12))} / month` : plan === "family" ? "Up to 4 people" : "1 account"}</p>
      <List items={[...PREMIUM, ...(plan === "family" ? ["You + 3 people you invite — everyone gets Premium"] : [])]} className="mt-6 flex-1" />
      {mine ? (
        <button disabled className="mt-6 w-full rounded-full bg-white/10 py-3 font-bold text-muted">Current plan</button>
      ) : current?.blocked ? (
        <p className="mt-6 rounded-lg bg-white/5 p-3 text-center text-sm text-muted">{current.blocked}</p>
      ) : current ? (
        <button onClick={() => setConfirming(true)} className="mt-6 w-full rounded-full bg-brand py-3 font-bold text-black hover:scale-105">{`Switch to ${info.name} ${interval === "year" ? "yearly" : "monthly"}`}</button>
      ) : (
        <form action={startCheckout} className="mt-6">
          <input type="hidden" name="planKey" value={planKeyOf(plan, interval)} />
          <PendingButton pending="Redirecting to Stripe…" className="w-full rounded-full bg-brand py-3 font-bold text-black hover:scale-105">{`Get ${info.name}`}</PendingButton>
        </form>
      )}
      {confirming && current && (
        <SwitchPlanModal from={{ plan: current.plan, interval: current.interval }} to={{ plan, interval }} renewsOn={current.renewsOn ?? null} losesMembers={losesMembers ? current.familyMembers ?? 0 : 0} onClose={() => setConfirming(false)} />
      )}
      {losesMembers && !mine && !current?.blocked && <p className="mt-3 text-center text-xs text-red-300">Your {current?.familyMembers} Family {current?.familyMembers === 1 ? "member" : "members"} will lose Premium.</p>}
      {!current && <p className="mt-3 text-center text-xs text-muted">Cancel any time. Secure checkout by Stripe.</p>}
    </div>
  );
}

function List({ items, className = "" }: { items: string[]; className?: string }) {
  return (
    <ul className={`space-y-2 text-sm ${className}`}>
      {items.map((t) => <li key={t} className="flex gap-2"><Check size={18} weight="bold" className="mt-0.5 shrink-0 text-brand" /><span>{t}</span></li>)}
    </ul>
  );
}
