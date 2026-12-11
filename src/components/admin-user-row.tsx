"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteUser, setUserRole } from "@/app/(admin)/admin/users/actions";
import { toast } from "@/stores/toast-store";

import type { UserPlan } from "@/use-cases/analytics/get-subscribers";
import { STATS_TZ } from "@/use-cases/stats-range";

type U = { id: string; display_name: string; email: string; role: string; created_at: string };

export default function UserRow({ u, isMe, plan }: { u: U; isMe: boolean; plan: UserPlan | null }) {
  const [pending, start] = useTransition();
  const [sure, setSure] = useState(false);
  const run = (fn: () => Promise<{ error?: string }>, ok: string) => start(async () => { const r = await fn(); toast(r.error ?? ok); setSure(false); });
  return (
    <tr className={`border-b border-white/5 ${pending ? "opacity-50" : ""}`}>
      <td className="py-2.5 font-bold">{u.display_name}{isMe && <span className="ml-2 text-xs font-normal text-muted">(you)</span>}</td>
      <td className="text-muted">{u.email}</td>
      <td className="text-muted">{new Date(u.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
      <td>
        <select value={u.role} disabled={isMe || pending} onChange={(e) => run(() => setUserRole(u.id, e.target.value), `${u.display_name} is now ${e.target.value}`)} className="rounded bg-elevated px-2 py-1 disabled:opacity-60">
          <option value="user">user</option>
          <option value="admin">admin</option>
        </select>
      </td>
      <td className={plan && plan.label !== "Free" ? "font-bold text-brand" : "text-muted"}>
        {plan ? plan.label : "—"}
        {plan?.until && <span className="ml-2 text-xs font-normal text-muted">until {new Date(plan.until).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: STATS_TZ })}</span>}
      </td>
      <td className="space-x-4 text-right">
        <Link href={`/admin/analytics/users/${u.id}`} className="text-muted hover:text-white">Listening</Link>
        {isMe ? null : sure ? (
          <span className="space-x-3">
            <button onClick={() => run(() => deleteUser(u.id), `Deleted ${u.display_name}`)} className="font-bold text-red-400">Delete forever</button>
            <button onClick={() => setSure(false)} className="text-muted hover:text-white">Cancel</button>
          </span>
        ) : <button onClick={() => setSure(true)} className="text-muted hover:text-white">Delete</button>}
      </td>
    </tr>
  );
}
