"use client";

import { useState, useTransition } from "react";
import { Copy, UserMinus } from "@phosphor-icons/react/dist/ssr";
import { createFamilyInvite, leaveFamily, removeFamilyMember } from "@/app/(app)/family/actions";
import Avatar from "@/components/avatar";
import { toast } from "@/stores/toast-store";
import type { FamilyInvite, FamilyMember } from "@/use-cases/get-billing-state";

const link = (code: string) => `${location.origin}/family/${code}`;
const copy = async (code: string) => {
  try { await navigator.clipboard.writeText(link(code)); toast("Invite link copied to clipboard"); }
  catch { toast("Couldn't copy the link"); }
};
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Khối "Family members" cho chủ gói: 4 chỗ (chủ + 3), tạo / copy link mời, gỡ thành viên. Server (RPC + RLS) mới là nơi cưỡng chế luật. */
export default function FamilyManager({ members, invites, seatsLeft, canInvite }: { members: FamilyMember[]; invites: FamilyInvite[]; seatsLeft: number; canInvite: boolean }) {
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const invite = () => start(async () => {
    const res = await createFamilyInvite();
    if (res.error || !res.code) return toast(res.error ?? "Couldn't create the invite");
    await copy(res.code);
  });
  const remove = (m: FamilyMember) => { setBusy(m.id); start(async () => { const res = await removeFamilyMember(m.id); setBusy(null); toast(res.error ?? `${m.name} was removed`); }); };

  return (
    <section className="rounded-lg bg-elevated p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">Family members</h2>
          <p className="text-sm text-muted">{members.length + 1} of 4 seats used · {seatsLeft} left</p>
        </div>
        {canInvite && (
          <button onClick={invite} disabled={pending} className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black hover:scale-105 disabled:opacity-60">
            {pending && !busy ? "Creating…" : "Invite"}
          </button>
        )}
      </div>
      {!canInvite && <p className="mt-3 text-sm text-muted">Your Family plan isn&apos;t active, so new invites are paused. Members regain Premium when you resubscribe to Family.</p>}
      <ul className="mt-4 divide-y divide-white/5">
        <li className="flex items-center gap-3 py-3 text-sm"><span className="font-bold">You</span><span className="text-muted">Plan owner</span></li>
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 py-3 text-sm">
            <Avatar src={m.avatar} name={m.name} size={32} />
            <span className="min-w-0 flex-1 truncate font-bold">{m.name}</span>
            <button aria-label={`Remove ${m.name}`} title="Remove" disabled={pending} onClick={() => remove(m)}
              className="flex items-center gap-1 rounded-full px-3 py-1.5 text-muted hover:bg-white/10 hover:text-white disabled:opacity-60"><UserMinus size={16} />{busy === m.id ? "Removing…" : "Remove"}</button>
          </li>
        ))}
      </ul>
      {invites.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1 text-sm font-bold text-muted">Pending invite links (single use, 7 days)</h3>
          <ul>
            {invites.map((i) => (
              <li key={i.code} className="flex items-center gap-3 py-2 text-sm">
                <span className="flex-1 text-muted">Expires {day(i.expiresAt)}</span>
                <button onClick={() => copy(i.code)} className="flex items-center gap-1 rounded-full px-3 py-1.5 hover:bg-white/10"><Copy size={16} />Copy link</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Thành viên rời gia đình. */
export function LeaveFamilyButton() {
  const [pending, start] = useTransition();
  const leave = () => start(async () => { const res = await leaveFamily(); toast(res.error ?? "You left the Family plan"); });
  return <button onClick={leave} disabled={pending} className="rounded-full bg-white/10 px-6 py-2.5 text-sm font-bold hover:bg-white/20 disabled:opacity-60">{pending ? "Leaving…" : "Leave Family"}</button>;
}
