import Link from "next/link";
import WrappedDayPart from "@/components/wrapped-day-part";
import type { WrappedResult } from "@/use-cases/analytics/get-wrapped";
import { formatListening } from "@/use-cases/analytics/wrapped-format";
import { WRAPPED_LABELS, type WrappedKind } from "@/use-cases/analytics/wrapped-period";

const KINDS = Object.keys(WRAPPED_LABELS) as WrappedKind[];
const day = (ymd: string) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-elevated p-4"><p className="text-sm text-muted">{label}</p><p className="mt-1 text-2xl font-extrabold tabular-nums">{value}</p></div>;
}

function Ranked({ title, rows }: { title: string; rows: { id: string; name: string; plays: number }[] }) {
  return (
    <div className="rounded-lg bg-elevated p-4">
      <h3 className="mb-2 font-bold">{title}</h3>
      <ol className="space-y-1.5 text-sm">
        {rows.map((r, i) => (
          <li key={r.id} className="flex items-baseline gap-3">
            <span className="w-5 text-right text-muted tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate font-bold">{r.name}</span>
            <span className="text-xs text-muted tabular-nums">{r.plays} {r.plays === 1 ? "play" : "plays"}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** "Your Wrapped" trên hồ sơ CỦA CHÍNH BẠN. Free: tổng + top 1 (server đã cắt); Premium: đủ bộ. */
export default function WrappedSection({ result, basePath }: { result: WrappedResult; basePath: string }) {
  return (
    <section aria-label="Your Wrapped" className="px-4 pb-2 md:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Your Wrapped</h2>
        <nav aria-label="Wrapped period" className="flex gap-2">
          {KINDS.map((k) => (
            <Link key={k} href={`${basePath}?wrapped=${k}`} scroll={false} aria-current={k === result.kind ? "page" : undefined}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ${k === result.kind ? "bg-white text-black" : "bg-white/10 hover:bg-white/20"}`}>{WRAPPED_LABELS[k]}</Link>
          ))}
        </nav>
      </div>

      {!result.ok ? <p className="text-sm text-muted">Your Wrapped isn’t available right now. Please try again later.</p>
        : !result.enough ? <p className="rounded-lg bg-elevated p-4 text-sm text-muted">Listen a bit more to see your Wrapped.</p>
        : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Time listened" value={formatListening(result.data.minutes * 60_000)} />
              <Stat label="Plays" value={result.data.plays.toLocaleString("en-US")} />
              <Stat label="Songs" value={result.data.tracks.toLocaleString("en-US")} />
              <Stat label="Artists" value={result.data.artists.toLocaleString("en-US")} />
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <Ranked title={result.premium ? "Top songs" : "Top song"} rows={result.data.topTracks.map((t) => ({ id: t.id, name: t.title, plays: t.plays }))} />
              <Ranked title={result.premium ? "Top artists" : "Top artist"} rows={result.data.topArtists} />
            </div>
            {result.premium ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <WrappedDayPart hoursUtc={result.data.hoursUtc} />
                <Stat label="Busiest day" value={result.data.busiestDay ? day(result.data.busiestDay) : "—"} />
                <Stat label="Top mood" value={result.data.topMood ? cap(result.data.topMood) : "—"} />
              </div>
            ) : (
              <p className="rounded-lg bg-elevated p-4 text-sm text-muted">
                Premium shows your top 5 songs and artists, the time of day you listen most, your busiest day and your top mood. <Link href={`${basePath}?tab=premium`} className="font-bold text-white hover:underline">See Premium</Link>
              </p>
            )}
          </div>
        )}
    </section>
  );
}
