import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import AdminLineChart from "@/components/admin-line-chart";
import AdminStatCard from "@/components/admin-stat-card";
import AdminTopTable from "@/components/admin-top-table";
import { Bar } from "@/components/skeleton";
import { supabaseServer } from "@/infra/supabase/server";
import { actionLabel, getAuditLog } from "@/use-cases/analytics/get-audit-log";
import { getOverview } from "@/use-cases/analytics/get-overview";
import { parseRangeDays } from "@/use-cases/analytics/range-param";
import { PRESET_DAYS } from "@/use-cases/stats-range";
import { STATS_TZ } from "@/use-cases/stats-range";

export const metadata = { title: "Analytics" };

function Skeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{Array.from({ length: 5 }, (_, i) => <Bar key={i} className="h-24" />)}</div>
      <Bar className="h-56" />
      <div className="grid gap-4 xl:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <Bar key={i} className="h-64" />)}</div>
    </div>
  );
}

async function Overview({ searchParams }: { searchParams: PageProps<"/admin/analytics">["searchParams"] }) {
  await connection();
  const days = parseRangeDays((await searchParams).range);
  const o = await getOverview(await supabaseServer(), days);
  return (
    <div className="space-y-6">
      <nav aria-label="Period" className="flex gap-2">
        {PRESET_DAYS.map((d) => (
          <Link key={d} href={`/admin/analytics?range=${d}`} aria-current={d === days ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-sm font-bold ${d === days ? "bg-white text-black" : "bg-elevated hover:bg-hover"}`}>Last {d} days</Link>
        ))}
      </nav>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{o.cards.map((c) => <AdminStatCard key={c.key} card={c} />)}</div>

      <section aria-label="Plays per day" className="rounded-lg bg-elevated p-4">
        <h2 className="mb-3 font-bold">Plays per {o.bucket}</h2>
        {o.hasData ? <AdminLineChart label="Plays" bucket={o.bucket} points={o.series.map((s) => ({ bucket: s.bucket, value: s.plays }))} />
          : <p className="py-10 text-center text-sm text-muted">No plays or shares in this period yet. Listen to a few songs and come back.</p>}
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <AdminTopTable title="Top songs" kind="track" rows={o.top.track} />
        <AdminTopTable title="Top artists" kind="artist" rows={o.top.artist} />
        <AdminTopTable title="Top playlists" kind="playlist" rows={o.top.playlist} />
      </div>
      <p className="text-xs text-muted">Days are UTC. A play counts after 60 seconds (or the whole song). “Finished songs” is the share of plays and skips that reached the end.</p>
    </div>
  );
}

async function AuditLog() {
  await connection();
  const rows = await getAuditLog(await supabaseServer(), 20);
  return (
    <section aria-label="Recent views of listening history" className="rounded-lg bg-elevated p-4">
      <h2 className="font-bold">Recent views of listening history</h2>
      <p className="mb-3 text-xs text-muted">Every time an admin opens someone’s listening history it is recorded here. Last 20.</p>
      {rows.length === 0 ? <p className="text-sm text-muted">No one has viewed a listening history yet.</p> : (
        <table className="w-full text-left text-sm">
          <thead className="text-muted"><tr><th className="pb-2 font-normal">When (UTC)</th><th className="pb-2 font-normal">Admin</th><th className="pb-2 font-normal">Action</th><th className="pb-2 font-normal">About</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-white/5">
                <td className="py-2 text-muted tabular-nums">{new Date(r.at).toLocaleString("en-US", { timeZone: STATS_TZ, month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })}</td>
                <td>{r.admin}</td><td className="text-muted">{actionLabel(r.action)}</td><td>{r.target ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default function AnalyticsPage(props: PageProps<"/admin/analytics">) {
  return (
    <div className="space-y-6">
      <Suspense fallback={<Skeleton />}><Overview searchParams={props.searchParams} /></Suspense>
      <Suspense fallback={<Bar className="h-40" />}><AuditLog /></Suspense>
    </div>
  );
}
