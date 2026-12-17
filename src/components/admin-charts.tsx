"use client";

import Link from "next/link";
import { useTransition } from "react";
import { removeChart, saveChart } from "@/app/(admin)/admin/playlists/actions";
import ChartCover from "@/components/chart-cover";
import { toast } from "@/stores/toast-store";
import { CHART_COLORS, CHART_KINDS, chartName, chartSlug, type Chart, type ChartColor } from "@/use-cases/charts";

export default function AdminCharts({ charts }: { charts: Chart[] }) {
  const [pending, start] = useTransition();
  const run = (action: Promise<{ error?: string }>, done: string) => start(async () => { const r = await action; toast(r.error ?? done); });
  return (
    <section className={`mb-10 max-w-4xl ${pending ? "opacity-50" : ""}`}>
      <h2 className="text-lg font-bold">Featured Charts</h2>
      <p className="mb-3 text-sm text-muted">Charts rank songs by plays automatically: Top Songs uses the last 7 days, Top 50 the last 24 hours. Vietnam charts include artists whose nationality is Vietnam.</p>
      <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {CHART_KINDS.map((kind) => {
          const on = charts.find((c) => chartSlug(c) === chartSlug(kind));
          const chart = on ?? kind;
          const name = chartName(kind);
          return (
            <li key={chartSlug(kind)}>
              <ChartCover chart={chart} className={`w-full ${on ? "" : "opacity-35"}`} />
              {on ? (
                <div className="mt-2 flex items-center justify-between gap-2 text-sm">
                  <select aria-label={`Cover color: ${name}`} value={chart.color} disabled={pending}
                    onChange={(e) => run(saveChart(kind.period, kind.region, e.target.value as ChartColor), `Updated ${name}`)}
                    className="rounded bg-elevated px-2 py-1">
                    {Object.entries(CHART_COLORS).map(([key, c]) => <option key={key} value={key}>{c.label}</option>)}
                  </select>
                  <Link href={`/chart/${chartSlug(kind)}`} className="text-muted hover:text-white">Open</Link>
                  <button disabled={pending} onClick={() => run(removeChart(kind.period, kind.region), `Removed ${name}`)} className="text-muted hover:text-white">Remove</button>
                </div>
              ) : (
                <button disabled={pending} onClick={() => run(saveChart(kind.period, kind.region, kind.color), `Created ${name}`)}
                  className="mt-2 w-full rounded-full border border-white/20 py-1.5 text-sm font-bold hover:border-white">Create {name}</button>
              )}
            </li>
          );
        })}
      </ul>

    </section>
  );
}
