import { Suspense } from "react";
import { connection } from "next/server";
import AdminFamilies from "@/components/admin-families";
import AdminStatCard from "@/components/admin-stat-card";
import { Bar } from "@/components/skeleton";
import { supabaseServer } from "@/infra/supabase/server";
import { getSubscribers } from "@/use-cases/analytics/get-subscribers";
import { formatUsd, PLAN_INFO } from "@/use-cases/stripe-plans";

export const metadata = { title: "Subscribers" };

const ROWS = [["individual", "month", "Individual · monthly"], ["individual", "year", "Individual · yearly"], ["family", "month", "Family · monthly"], ["family", "year", "Family · yearly"]] as const;

async function Content() {
  await connection();
  const s = await getSubscribers(await supabaseServer());
  const card = (key: "plays" | "listeners" | "shares" | "skips", label: string, value: number) => <AdminStatCard card={{ key, label, value, delta: null, goodWhen: "up" }} />;
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {card("listeners", "Active subscribers", s.counts.total)}
        <div className="rounded-lg bg-elevated p-4"><p className="text-sm text-muted">Monthly revenue (MRR)</p><p className="mt-1 text-3xl font-extrabold tabular-nums">{formatUsd(s.mrrCents)}</p><p className="mt-1 h-5 text-xs text-muted">yearly plans ÷ 12</p></div>
        {card("plays", "New · last 30 days", s.added30)}
        {card("skips", "Canceled · last 30 days", s.canceled30)}
      </div>

      <section aria-label="Plans" className="rounded-lg bg-elevated p-4">
        <h2 className="mb-3 font-bold">Plans</h2>
        <table className="w-full max-w-xl text-left text-sm">
          <thead className="text-muted"><tr><th className="pb-2 font-normal">Plan</th><th className="pb-2 text-right font-normal">Price</th><th className="pb-2 text-right font-normal">Subscribers</th></tr></thead>
          <tbody>
            {ROWS.map(([plan, interval, label]) => (
              <tr key={label} className="border-t border-white/5">
                <td className="py-2">{label}</td>
                <td className="text-right tabular-nums text-muted">{formatUsd(interval === "month" ? PLAN_INFO[plan].monthlyCents : PLAN_INFO[plan].yearlyCents)}/{interval === "month" ? "mo" : "yr"}</td>
                <td className="text-right tabular-nums">{s.counts[`${plan}_${interval}`]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-label="Families">
        <h2 className="mb-1 font-bold">Families</h2>
        <p className="mb-3 text-sm text-muted">Remove a member to free their seat, or revoke the owner’s unused invite links. Every action is recorded in the audit log.</p>
        <AdminFamilies families={s.families} />
      </section>
      <p className="text-xs text-muted">Revenue is computed from the plans stored in the app, not from Stripe payments. Until Stripe goes live these are test subscriptions.</p>
    </div>
  );
}

export default function SubscribersPage() {
  return <Suspense fallback={<div aria-busy="true" className="space-y-6"><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Bar key={i} className="h-24" />)}</div><Bar className="h-48" /></div>}><Content /></Suspense>;
}
