import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import ChartCover from "@/components/chart-cover";
import { PageSkeleton } from "@/components/skeleton";
import TrackList from "@/components/track-list";
import { chartDescription, chartName, findKind } from "@/use-cases/charts";
import { formatSongs } from "@/use-cases/format-duration";
import { getChartPage } from "@/use-cases/get-chart-page";

async function Content({ params }: { params: PageProps<"/chart/[slug]">["params"] }) {
  await connection();
  const p = await getChartPage((await params).slug);
  if (!p) notFound();
  return (
    <>
      <div className="flex flex-col items-start gap-4 bg-gradient-to-b from-[#4a4a4a] to-transparent p-4 pt-12 sm:flex-row sm:items-end sm:gap-6 md:p-6 md:pt-16">
        <ChartCover chart={p.chart} className="size-44 shrink-0 shadow-2xl shadow-black/50 sm:size-[232px]" />
        <div className="min-w-0">
          <p className="text-sm font-bold">Chart</p>
          <h1 className="my-2 line-clamp-2 text-[clamp(2.5rem,6vw,5rem)] leading-none font-black">{chartName(p.chart)}</h1>
          <p className="mb-2 text-sm text-muted">{chartDescription(p.chart)}</p>
          <p className="text-sm text-muted">{formatSongs(p.tracks.length, p.totalSeconds)}</p>
        </div>
      </div>
      <TrackList tracks={p.tracks} all source={{ type: "other" }}
        empty={p.chart.period === "day" ? "No plays in the last 24 hours yet." : "No plays in the last 7 days yet."} />
    </>
  );
}

export async function generateMetadata({ params }: PageProps<"/chart/[slug]">) {
  const kind = findKind((await params).slug);
  return { title: kind ? chartName(kind) : "Chart" };
}

export default function ChartPage(props: PageProps<"/chart/[slug]">) {
  return <Suspense fallback={<PageSkeleton />}><Content params={props.params} /></Suspense>;
}
