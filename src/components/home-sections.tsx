import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Heart } from "@phosphor-icons/react/dist/ssr";
import BlendInvites from "@/components/blend-invites";
import CardRow from "@/components/card-row";
import ChartRow from "@/components/chart-row";
import Cover from "@/components/cover";
import MadeForYou from "@/components/made-for-you";
import RadioRow from "@/components/radio-row";
import RecentsRow from "@/components/recents-row";
import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { listArtists } from "@/use-cases/list-artists";
import { listCharts } from "@/use-cases/list-charts";
import { listFeaturedPlaylists } from "@/use-cases/list-featured-playlists";
import { listLibrary } from "@/use-cases/list-library";
import { listRadios } from "@/use-cases/list-radios";
import { listRecents } from "@/use-cases/list-recents";

const quick = "flex items-center gap-3 overflow-hidden rounded bg-white/10 pr-3 font-bold hover:bg-white/20";

export default async function HomeSections() {
  await connection();
  const sb = await supabaseServer();
  const [mine, featured, artists, charts, radios, recents] = await Promise.all([listLibrary(), listFeaturedPlaylists(), listArtists(), listCharts(sb), listRadios(sb), listRecents()]);
  return (
    <>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <Link href="/liked" className={quick}>
          <span className="flex size-12 items-center justify-center bg-gradient-to-br from-[#450af5] to-[#8e8ee5]"><Heart weight="fill" size={20} /></span>
          Liked Songs
        </Link>
        {mine.items.slice(0, 7).map((it) => (
          <Link key={it.key} href={it.href} className={quick}>
            <Cover src={it.image} round={it.round} person={it.round} className="size-12 !rounded-none" />
            <span className="truncate">{it.name}</span>
          </Link>
        ))}
      </div>
      <Suspense fallback={null}><BlendInvites /></Suspense>
      <Suspense fallback={null}><MadeForYou /></Suspense>
      <RadioRow radios={radios} />
      <RecentsRow items={recents} />
      <CardRow title="Artists" items={artists.map((a) => ({ id: a.id, title: a.name, subtitle: "Artist", href: `/artist/${a.id}`, image: mediaUrl(a.image_key), round: true }))} />
      <ChartRow charts={charts} />
      <CardRow title="Featured playlists" items={featured.map((p) => ({ id: p.id, title: p.name, subtitle: "Playlist", href: `/playlist/${p.id}`, image: p.image }))} />
    </>
  );
}
