"use client";

import { useState } from "react";
import { Check } from "@phosphor-icons/react/dist/ssr";
import { startCheckout } from "@/app/(app)/premium/actions";
import PendingButton from "@/components/pending-button";
import { formatUsd, PLAN_INFO, planKeyOf, priceCents, type Interval, type Plan } from "@/use-cases/stripe-plans";

const FREE = ["Millions of songs, playlists and artists", "Smart search (by meaning, lyrics, typos)", "Release Radar", "Song menu and drag-and-drop queue", "About this song", "Wrapped (short version)"];
const PREMIUM = ["Licensed music — Premium only", "Autoplay, mood queue, Daily Mix, AI Playlist, Blend", "Full-screen lyrics and lyrics translation", "Full Wrapped"];

/** Thẻ giá Free / Individual / Family + công tắc Monthly / Yearly. Nút mua gửi form tới Server Action `startCheckout`. */
export default function PremiumPlans() {
  const [interval, setInterval] = useState<Interval>("month");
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
      <div className="grid gap-4 md:grid-cols-3">
        <div className="flex flex-col rounded-lg bg-elevated p-6">
          <h2 className="text-xl font-black">Free</h2>
          <p className="mt-2 text-3xl font-black">$0</p>
          <p className="text-sm text-muted">Forever</p>
          <List items={FREE} className="mt-6" />
        </div>
        {(["individual", "family"] as const).map((plan) => <PlanCard key={plan} plan={plan} interval={interval} />)}
      </div>
    </div>
  );
}

function PlanCard({ plan, interval }: { plan: Plan; interval: Interval }) {
  const info = PLAN_INFO[plan];
  const cents = priceCents(plan, interval);
  return (
    <div className={`flex flex-col rounded-lg bg-elevated p-6 ${plan === "family" ? "ring-1 ring-brand/60" : ""}`}>
      <h2 className="text-xl font-black">{info.name}</h2>
      <p className="mt-2 text-3xl font-black">{formatUsd(cents)}<span className="text-base font-normal text-muted"> / {interval}</span></p>
      <p className="text-sm text-muted">{interval === "year" ? `About ${formatUsd(Math.round(cents / 12))} / month` : plan === "family" ? "Up to 4 people" : "1 account"}</p>
      <List items={[...PREMIUM, ...(plan === "family" ? ["You + 3 people you invite — everyone gets Premium"] : [])]} className="mt-6 flex-1" />
      <form action={startCheckout} className="mt-6">
        <input type="hidden" name="planKey" value={planKeyOf(plan, interval)} />
        <PendingButton pending="Redirecting to Stripe…" className="w-full rounded-full bg-brand py-3 font-bold text-black hover:scale-105">Get {info.name}</PendingButton>
      </form>
      <p className="mt-3 text-center text-xs text-muted">Cancel any time. Secure checkout by Stripe.</p>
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
