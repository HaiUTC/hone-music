"use client";

import { useState, useTransition } from "react";
import { removeFamilyMember, revokeFamilyInvites } from "@/app/(admin)/admin/subscribers/actions";
import { toast } from "@/stores/toast-store";
import { FAMILY_MEMBER_LIMIT, type FamilyRow } from "@/use-cases/analytics/get-subscribers";
import { STATS_TZ } from "@/use-cases/stats-range";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: STATS_TZ });

function Family({ f }: { f: FamilyRow }) {
  const [pending, start] = useTransition();
  const [sure, setSure] = useState<string | "invites" | null>(null);
  const run = (fn: () => Promise<{ error?: string; count?: number }>, ok: (n?: number) => string) => start(async () => { const r = await fn(); toast(r.error ?? ok(r.count)); setSure(null); });
  return (
    <li className={`rounded-lg bg-elevated p-4 ${pending ? "opacity-50" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold">{f.ownerName}<span className={`ml-3 rounded-full px-2 py-0.5 text-xs font-bold ${f.active ? "bg-brand/20 text-brand" : "bg-white/10 text-muted"}`}>{f.active ? "Active" : f.status ? `Plan ${f.status}` : "No plan"}</span></p>
        <p className="text-sm text-muted">{f.members.length}/{FAMILY_MEMBER_LIMIT} members</p>
      </div>
      {f.members.length === 0 ? <p className="mt-2 text-sm text-muted">No members yet.</p> : (
        <ul className="mt-2">
          {f.members.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 border-t border-white/5 py-2 text-sm">
              <span className="min-w-0 truncate">{m.name}<span className="ml-3 text-xs text-muted">joined {day(m.joinedAt)}</span></span>
              {sure === m.id ? (
                <span className="shrink-0 space-x-3">
                  <button disabled={pending} onClick={() => run(() => removeFamilyMember(m.id), () => `Removed ${m.name}`)} className="font-bold text-red-400">Remove</button>
                  <button onClick={() => setSure(null)} className="text-muted hover:text-white">Cancel</button>
                </span>
              ) : <button onClick={() => setSure(m.id)} className="shrink-0 text-muted hover:text-white">Remove</button>}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex items-center justify-between gap-3 border-t border-white/5 pt-2 text-sm">
        <span className="text-muted">{f.pendingInvites} invite link{f.pendingInvites === 1 ? "" : "s"} still valid</span>
        {sure === "invites" ? (
          <span className="space-x-3">
            <button disabled={pending} onClick={() => run(() => revokeFamilyInvites(f.ownerId), (n) => `Revoked ${n ?? 0} link${n === 1 ? "" : "s"}`)} className="font-bold text-red-400">Revoke</button>
            <button onClick={() => setSure(null)} className="text-muted hover:text-white">Cancel</button>
          </span>
        ) : <button disabled={f.pendingInvites === 0} onClick={() => setSure("invites")} className="text-muted hover:text-white disabled:opacity-40">Revoke links</button>}
      </div>
    </li>
  );
}

export default function AdminFamilies({ families }: { families: FamilyRow[] }) {
  if (!families.length) return <p className="text-sm text-muted">No Family plans yet.</p>;
  return <ul className="grid gap-3 lg:grid-cols-2">{families.map((f) => <Family key={f.ownerId} f={f} />)}</ul>;
}
