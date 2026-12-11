import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import MixHeader from "@/components/mix-header";
import SaveMixButton from "@/components/save-mix-button";
import { PageSkeleton } from "@/components/skeleton";
import TrackList from "@/components/track-list";
import UpgradeButton from "@/components/upgrade-button";
import { getMix } from "@/use-cases/list-made-for-you";
import { needsPremium, parseMixKind } from "@/use-cases/recommend/mix-kind";

const LABEL = { daily: "Daily Mix", discover: "Discover", radar: "Release Radar" } as const;

async function Content({ params }: { params: PageProps<"/made-for-you/[kind]">["params"] }) {
  const kind = parseMixKind((await params).kind);
  if (!kind) notFound();
  await connection();
  const { signedIn, premium, mix } = await getMix(kind);
  if (!signedIn) notFound();
  if (needsPremium(kind) && !premium) {
    return (
      <div className="p-5 md:p-8">
        <h1 className="text-3xl font-black">{LABEL[kind.type]}</h1>
        <p className="mt-3 max-w-xl text-muted">{LABEL[kind.type]} is for Premium members. Upgrade to get mixes made from the songs you like.</p>
        <UpgradeButton className="mt-5" />
      </div>
    );
  }
  if (!mix) {
    return (
      <div className="p-5 md:p-8">
        <h1 className="text-3xl font-black">{LABEL[kind.type]}</h1>
        <p className="mt-3 max-w-xl text-muted">This mix isn&apos;t available right now. Like a few more songs, then check back.</p>
        <Link href="/made-for-you" className="mt-5 inline-block font-bold underline">Back to Made for you</Link>
      </div>
    );
  }
  return (
    <>
      <MixHeader title={mix.title} description={mix.description} covers={mix.tracks.map((t) => t.cover)} songs={mix.tracks.length} totalSeconds={mix.tracks.reduce((n, t) => n + t.duration, 0)} />
      <TrackList tracks={mix.tracks} all source={{ type: "other" }} actions={<SaveMixButton kind={mix.kind} />} empty="No songs yet." />
    </>
  );
}

export const metadata = { title: "Made for you", robots: { index: false } };

export default function MadeForYouKindPage(props: PageProps<"/made-for-you/[kind]">) {
  return <Suspense fallback={<PageSkeleton />}><Content params={props.params} /></Suspense>;
}
