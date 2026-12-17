"use client";

import Link from "next/link";
import { useTransition } from "react";
import { removeChart, saveChart, setVietnameseArtist } from "@/app/(admin)/admin/playlists/actions";
import ChartCover from "@/components/chart-cover";
import { toast } from "@/stores/toast-store";
import { CHART_COLORS, CHART_KINDS, chartName, chartSlug, type Chart, type ChartColor } from "@/use-cases/charts";

type Artist = { id: string; name: string; vietnamese: boolean };

export default function AdminCharts({ charts, artists }: { charts: Chart[]; artists: Artist[] }) {
  const [pending, start] = useTransition();
  const run = (action: Promise<{ error?: string }>, done: string) => start(async () => { const r = await action; toast(r.error ?? done); });
  return (
    <section className={`mb-10 max-w-4xl ${pending ? "opacity-50" : ""}`}>
      <h2 className="text-lg font-bold">Featured Charts</h2>
      <p className="mb-3 text-sm text-muted">Charts rank songs by plays automatically: Top Songs uses the last 7 days, Top 50 the last 24 hours.</p>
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

      <h3 className="mt-6 font-bold">Vietnamese artists</h3>
      <p className="mb-2 text-sm text-muted">Their songs make up the Vietnam charts.</p>
      {artists.length ? (
        <div className="flex flex-wrap gap-2">
          {artists.map((a) => (
            <button key={a.id} aria-pressed={a.vietnamese} disabled={pending}
              onClick={() => run(setVietnameseArtist(a.id, !a.vietnamese), a.vietnamese ? `Removed ${a.name} from Vietnam charts` : `Added ${a.name} to Vietnam charts`)}
              className={`rounded-full px-3 py-1.5 text-sm ${a.vietnamese ? "bg-brand font-bold text-black" : "bg-white/10 hover:bg-white/20"}`}>{a.name}</button>
          ))}
        </div>
      ) : <p className="text-sm text-muted">No artists yet.</p>}
    </section>
  );
}
