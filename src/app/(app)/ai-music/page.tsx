import { connection } from "next/server";
import { Suspense } from "react";
import { Sparkle } from "@phosphor-icons/react/dist/ssr";
import AiMusicStudio from "@/components/ai-music-studio";
import AiSongManager from "@/components/ai-song-manager";
import { PageSkeleton } from "@/components/skeleton";
import TrackList from "@/components/track-list";
import { listAiMusic, listCoverChoices } from "@/use-cases/list-ai-music";

export const maxDuration = 60; // làm mới job xong thì tải 2 bài mp3 từ kie.ai về R2 ngay trong server action

async function Content() {
  await connection();
  const [{ jobs, tracks }, songs] = await Promise.all([listAiMusic(), listCoverChoices()]);
  return (
    <>
      <div className="px-6 pt-10 pb-2">
        <p className="flex items-center gap-2 text-sm font-bold"><Sparkle size={16} weight="fill" className="text-brand" />AI Music</p>
        <h1 className="mt-1 text-5xl font-black">Create a song</h1>
        <p className="mt-2 max-w-2xl text-muted">Describe it, write your own lyrics, or cover a song from Rhythm. Premium members can create as many songs as they like.</p>
      </div>
      <AiMusicStudio initialJobs={jobs} songs={songs} />
      <h2 className="px-6 pt-2 text-2xl font-bold">Your AI songs</h2>
      <TrackList tracks={tracks} all dateAdded source={{ type: "other" }} empty="Your songs will appear here once they're ready." />
      <AiSongManager songs={tracks.map((t) => ({ id: t.id, title: t.title }))} />
    </>
  );
}

export const metadata = { title: "AI Music", robots: { index: false } };

export default function AiMusicPage() {
  return <Suspense fallback={<PageSkeleton />}><Content /></Suspense>;
}
