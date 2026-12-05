import { connection } from "next/server";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeleton";
import LikedHeader from "@/components/liked-header";
import TrackList from "@/components/track-list";
import { listLikedTracks } from "@/use-cases/list-liked-tracks";

async function Content() {
  await connection();
  const { me, tracks } = await listLikedTracks();
  return (
    <>
      <LikedHeader owner={me} songs={tracks.length} totalSeconds={tracks.reduce((n, t) => n + t.duration, 0)} />
      <TrackList tracks={tracks} all dateAdded source={{ type: "liked" }} empty="Songs you like will appear here. Tap the heart on any song to save it." />
    </>
  );
}

export const metadata = { title: "Liked Songs", robots: { index: false } };

export default function LikedPage() {
  return <Suspense fallback={<PageSkeleton />}><Content /></Suspense>;
}
