import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import AdminLineChart from "@/components/admin-line-chart";
import AdminStatCard from "@/components/admin-stat-card";
import { Bar } from "@/components/skeleton";
import { supabaseServer } from "@/infra/supabase/server";
import { getEntityStats, isKind } from "@/use-cases/analytics/get-entity-stats";
import { parseRangeDays } from "@/use-cases/analytics/range-param";
import { PRESET_DAYS, bucketLabel } from "@/use-cases/stats-range";

export const metadata = { title: "Analytics" };
const KIND_LABEL = { track: "Song", artist: "Artist", playlist: "Playlist" } as const;

async function Detail({ params, searchParams }: { params: PageProps<"/admin/analytics/[type]/[id]">["params"]; searchParams: PageProps<"/admin/analytics/[type]/[id]">["searchParams"] }) {
  await connection();
  const { type, id } = await params;
  if (!isKind(type)) notFound();
  const days = parseRangeDays((await searchParams).range);
  const s = await getEntityStats(await supabaseServer(), type, id, days);
  if (!s) notFound();
  const base = `/admin/analytics/${type}/${id}`;
  return (
    <div className="space-y-6">
      <div>
        <Link href={`/admin/analytics?range=${days}`} className="text-sm font-bold text-muted hover:text-white">← Analytics</Link>
        <p className="mt-3 text-sm text-muted">{KIND_LABEL[type]}</p>
        <h2 className="text-3xl font-extrabold">{s.name}</h2>
        {s.sub && <p className="text-muted">{s.sub}</p>}
      </div>
      <nav aria-label="Period" className="flex gap-2">
        {PRESET_DAYS.map((d) => (
          <Link key={d} href={`${base}?range=${d}`} aria-current={d === days ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-sm font-bold ${d === days ? "bg-white text-black" : "bg-elevated hover:bg-hover"}`}>Last {d} days</Link>
        ))}
      </nav>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <AdminStatCard card={{ key: "plays", label: "Plays", value: s.totals.plays, delta: null, goodWhen: "up" }} />
        <AdminStatCard card={{ key: "shares", label: "Shares", value: s.totals.shares, delta: null, goodWhen: "up" }} />
        <div className="rounded-lg bg-elevated p-4">
          <p className="text-sm text-muted">Best {s.bucket}</p>
          <p className="mt-1 text-3xl font-extrabold tabular-nums">{s.totals.peak ? s.totals.peak.plays.toLocaleString("en-US") : "—"}</p>
          <p className="mt-1 h-5 text-xs text-muted">{s.totals.peak ? bucketLabel(s.totals.peak.bucket, s.bucket) : ""}</p>
        </div>
      </div>
      <section aria-label="Plays" className="rounded-lg bg-elevated p-4">
        <h3 className="mb-3 font-bold">Plays per {s.bucket}</h3>
        {s.totals.plays + s.totals.shares > 0 ? <AdminLineChart label="Plays" bucket={s.bucket} points={s.series.map((p) => ({ bucket: p.bucket, value: p.plays }))} />
          : <p className="py-10 text-center text-sm text-muted">No plays or shares in this period.</p>}
      </section>
      {s.totals.plays > 0 && (
        <section aria-label="Listeners" className="rounded-lg bg-elevated p-4">
          <h3 className="mb-3 font-bold">Listeners per {s.bucket}</h3>
          <AdminLineChart label="Listeners" bucket={s.bucket} points={s.series.map((p) => ({ bucket: p.bucket, value: p.listeners }))} />
        </section>
      )}
      <p className="text-xs text-muted">{type === "playlist" ? "Plays are counted when a song was started from this playlist. " : ""}Days are UTC. A play counts after 60 seconds (or the whole song).</p>
    </div>
  );
}

export default function EntityAnalyticsPage(props: PageProps<"/admin/analytics/[type]/[id]">) {
  return <Suspense fallback={<div aria-busy="true" className="space-y-6"><Bar className="h-16 w-1/2" /><Bar className="h-24" /><Bar className="h-56" /></div>}><Detail params={props.params} searchParams={props.searchParams} /></Suspense>;
}
