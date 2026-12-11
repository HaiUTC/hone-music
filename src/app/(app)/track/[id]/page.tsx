import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import Cover from "@/components/cover";
import ShareButton from "@/components/share-button";
import ShareVisitBeacon from "@/components/share-visit-beacon";
import { PageSkeleton } from "@/components/skeleton";
import TrackList from "@/components/track-list";
import { getTrackPage } from "@/use-cases/get-track-page";
import { toMetadata, trackMeta } from "@/use-cases/get-page-meta";

async function Content({ params }: { params: PageProps<"/track/[id]">["params"] }) {
  await connection();
  const page = await getTrackPage((await params).id);
  if (!page) notFound();
  const { track, artistId, more } = page;
  return (
    <>
      <ShareVisitBeacon type="track" id={track.id} />
      <div className="flex flex-col items-start gap-4 p-4 pt-8 sm:flex-row sm:items-end sm:gap-6 md:p-6 md:pt-10">
        <Cover src={track.cover} className="size-40 shrink-0 sm:size-48 shadow-2xl shadow-black/50" />
        <div className="min-w-0">
          <p className="text-sm font-bold">Song</p>
          <h1 className="line-clamp-2 text-[clamp(2rem,5vw,4.5rem)] leading-tight font-black">{track.title}</h1>
          <p className="mt-3 text-sm text-muted">
            <Link href={track.artistHref} className="font-bold text-white hover:underline">{track.artist}</Link>
          </p>
        </div>
      </div>
      <TrackList tracks={[track]} all actions={<ShareButton type="track" id={track.id} title={track.title} />} />
      {artistId && more.length > 0 && <TrackList tracks={more} heading={`More from ${track.artist}`} source={{ type: "artist", id: artistId }} />}
    </>
  );
}

export async function generateMetadata({ params }: PageProps<"/track/[id]">) {
  const { id } = await params;
  return toMetadata(await trackMeta(id), `/track/${id}`, "music.song");
}

export default function TrackPage(props: PageProps<"/track/[id]">) {
  return <Suspense fallback={<PageSkeleton />}><Content params={props.params} /></Suspense>;
}
