"use client";

import { useEffect, useRef, useState } from "react";
import { previewPlanSwitch, switchPlan } from "@/app/(app)/billing/actions";
import PendingButton from "@/components/pending-button";
import { useDismiss } from "@/hooks/use-dismiss";
import { CHANGE_PLAN_MESSAGES, type PlanPreview } from "@/use-cases/change-plan";
import { formatMoney } from "@/use-cases/list-invoices";
import { formatUsd, planKeyOf, planName, priceCents, type Interval, type Plan } from "@/use-cases/stripe-plans";

const label = (plan: Plan, interval: Interval) => `${planName(plan)} ${interval === "year" ? "yearly" : "monthly"}`;
const price = (plan: Plan, interval: Interval) => `${formatUsd(priceCents(plan, interval))} / ${interval}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

/**
 * Hộp xác nhận trước khi đổi gói: nói rõ ĐỔI TỪ gì SANG gì, bị trừ bao nhiêu NGAY (số thật từ bản xem trước hoá đơn của Stripe),
 * gia hạn khi nào, và cảnh báo mất thành viên Family. Chỉ khi bấm "Confirm" mới gọi `switchPlan`.
 */
export default function SwitchPlanModal({ from, to, renewsOn, losesMembers, onClose }: {
  from: { plan: Plan; interval: Interval }; to: { plan: Plan; interval: Interval }; renewsOn: string | null; losesMembers: number; onClose: () => void;
}) {
  const [preview, setPreview] = useState<PlanPreview | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const planKey = planKeyOf(to.plan, to.interval);
  useDismiss(card, true, onClose);
  useEffect(() => {
    let live = true;
    previewPlanSwitch(planKey).then((p) => live && setPreview(p)).catch(() => live && setPreview({ ok: false, code: "failed" }));
    return () => { live = false; };
  }, [planKey]);

  const ok = preview?.ok ? preview : null;
  const next = ok?.renewsOn ?? renewsOn;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div ref={card} role="dialog" aria-modal="true" aria-label="Confirm plan change" className="w-full max-w-md rounded-lg bg-elevated p-6 shadow-2xl">
        <h2 className="text-xl font-bold">Switch to {label(to.plan, to.interval)}?</h2>
        <div className="mt-4 flex items-center gap-3 rounded-lg bg-white/5 p-4 text-sm">
          <div className="min-w-0 flex-1"><p className="text-xs text-muted">Current</p><p className="font-bold">{label(from.plan, from.interval)}</p><p className="text-muted">{price(from.plan, from.interval)}</p></div>
          <span aria-hidden className="text-muted">→</span>
          <div className="min-w-0 flex-1"><p className="text-xs text-muted">New</p><p className="font-bold">{label(to.plan, to.interval)}</p><p className="text-muted">{price(to.plan, to.interval)}</p></div>
        </div>

        <div className="mt-4 text-sm" aria-live="polite">
          {preview === null ? <p className="text-muted">Calculating what you&apos;ll pay…</p>
            : !ok ? <p role="alert" className="text-red-400">{preview.ok ? "" : preview.code === "failed" ? "Couldn't calculate the price right now. Please try again." : CHANGE_PLAN_MESSAGES[preview.code]}</p>
            : (
              <>
                {ok.dueNowCents > 0
                  ? <p>You&apos;ll be charged <b>{formatMoney(ok.dueNowCents, ok.currency)}</b> today on your card on file. That&apos;s the price difference for the rest of your current period.</p>
                  : ok.creditCents > 0
                    ? <p>You won&apos;t be charged today. <b>{formatMoney(ok.creditCents, ok.currency)}</b> of unused time will be credited to your next invoice.</p>
                    : <p>You won&apos;t be charged anything extra today.</p>}
                <p className="mt-2 text-muted">Your new plan starts right away{next ? <>, then <b className="text-white">{price(to.plan, to.interval)}</b> renews on {day(next)}</> : ""}.</p>
              </>
            )}
          {losesMembers > 0 && <p className="mt-3 text-red-300">Your {losesMembers} Family {losesMembers === 1 ? "member" : "members"} will lose Premium.</p>}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button onClick={onClose} className="rounded-full px-5 py-2.5 text-sm font-bold text-muted hover:text-white">Cancel</button>
          <form action={switchPlan}>
            <input type="hidden" name="planKey" value={planKey} />
            <PendingButton pending="Switching…" disabled={!ok} className="rounded-full bg-brand px-6 py-2.5 text-sm font-bold text-black enabled:hover:scale-105">Confirm switch</PendingButton>
          </form>
        </div>
      </div>
    </div>
  );
}
