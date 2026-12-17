import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import CardRow from "@/components/card-row";
import { madeForYouItems } from "@/components/made-for-you";
import RadioRow from "@/components/radio-row";
import RecentsRow from "@/components/recents-row";
import { SHOW_ALL_MAX } from "@/components/row-header";
import { PageSkeleton } from "@/components/skeleton";
import TrackList from "@/components/track-list";
import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { listAllArtists, type RegionArtist } from "@/use-cases/list-artists";
import { listNewSongs } from "@/use-cases/list-new-songs";
import { listRadios } from "@/use-cases/list-radios";
import { listRecents } from "@/use-cases/list-recents";

const TITLES = { radios: "Popular radio", artists: "Artists", "made-for-you": "Made for you", recents: "Recents", "new-songs": "New songs" } as const;
type Section = keyof typeof TITLES;
const isSection = (s: string): s is Section => Object.hasOwn(TITLES, s);

const artistCards = (artists: RegionArtist[]) => artists.map((a) => ({ id: a.id, title: a.name, subtitle: "Artist", href: `/artist/${a.id}`, image: mediaUrl(a.image_key), round: true }));

/** Nội dung trang "Show all": tối đa SHOW_ALL_MAX thẻ; riêng Artists hiện hết, chia Vietnam / Global. */
async function body(section: Section) {
  switch (section) {
    case "radios":
      return <RadioRow all radios={await listRadios(await supabaseServer(), SHOW_ALL_MAX)} />;
    case "recents":
      return <RecentsRow all items={(await listRecents()).slice(0, SHOW_ALL_MAX)} />;
    case "made-for-you":
      return <CardRow wrap title={TITLES[section]} items={(await madeForYouItems()).slice(0, SHOW_ALL_MAX)} />;
    case "new-songs":
      return <><h2 className="mt-8 px-2 text-2xl font-bold">{TITLES[section]}</h2><TrackList tracks={await listNewSongs(SHOW_ALL_MAX)} all source={{ type: "other" }} /></>;
    case "artists": {
      const artists = await listAllArtists();
      return (
        <>
          <CardRow wrap title="Vietnam" items={artistCards(artists.filter((a) => a.region === "vn"))} />
          <CardRow wrap title="Global" items={artistCards(artists.filter((a) => a.region !== "vn"))} />
        </>
      );
    }
  }
}

async function Content({ params }: { params: PageProps<"/show/[section]">["params"] }) {
  await connection();
  const { section } = await params;
  if (!isSection(section)) notFound();
  return <div className="p-4 md:p-6">{await body(section)}</div>;
}

export async function generateMetadata({ params }: PageProps<"/show/[section]">) {
  const { section } = await params;
  return { title: isSection(section) ? TITLES[section] : "Show all", robots: { index: false } };
}

export default function ShowAllPage(props: PageProps<"/show/[section]">) {
  return <Suspense fallback={<PageSkeleton />}><Content params={props.params} /></Suspense>;
}
