import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import LogoMark from "@/components/logo-mark";
import { RadioBanner } from "@/components/radio-art";
import { PageSkeleton } from "@/components/skeleton";
import TrackList from "@/components/track-list";
import { formatSongs } from "@/use-cases/format-duration";
import { getRadioPage } from "@/use-cases/get-radio-page";
import { radioName, withLine } from "@/use-cases/radios";

async function Content({ params }: { params: PageProps<"/radio/[id]">["params"] }) {
  await connection();
  const p = await getRadioPage((await params).id);
  if (!p) notFound();
  return (
    <>
      <div className="relative flex h-80 items-end md:h-96">
        <RadioBanner radio={p.radio} />
        <div className="relative min-w-0 p-4 md:p-6">
          <p className="text-sm font-bold">Radio</p>
          <h1 className="my-2 line-clamp-2 text-[clamp(2.5rem,6vw,6rem)] leading-none font-black">{radioName(p.radio.name)}</h1>
          <p className="mb-2 text-sm">{withLine(p.radio.others)}</p>
          <p className="flex items-center gap-2 text-sm"><LogoMark className="size-6" /><span className="font-bold">Rhythm</span><span className="text-muted">• {formatSongs(p.tracks.length, p.totalSeconds)}</span></p>
        </div>
      </div>
      <TrackList tracks={p.tracks} all source={{ type: "other" }} />
    </>
  );
}

export default function RadioPage(props: PageProps<"/radio/[id]">) {
  return <Suspense fallback={<PageSkeleton />}><Content params={props.params} /></Suspense>;
}
