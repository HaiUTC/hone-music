import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/skeleton";
import { connection } from "next/server";
import CardRow from "@/components/card-row";
import SearchBox from "@/components/search-box";
import ResultList from "@/components/result-list";
import TopResult from "@/components/top-result";
import TrackList from "@/components/track-list";
import { search, trackToHit } from "@/use-cases/search";

const TYPES = [["all", "All"], ["songs", "Songs"], ["artists", "Artists"], ["playlists", "Playlists"]] as const;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Results({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const type = TYPES.some(([t]) => t === one(sp.type)) ? one(sp.type) : "all";
  if (!q) return <p className="p-4 text-muted md:p-6">Search for songs, artists and playlists.</p>;

  const { hits, top, topTracks, featuring, didYouMean } = await search(q);
  const of = (kind: string) => hits.filter((h) => h.kind === kind);
  // top là nghệ sĩ → liệt kê luôn bài của họ ngay dưới, rồi tới các kết quả còn lại
  const artistSongs = top?.kind === "artist" ? topTracks.slice(0, 10).map(trackToHit) : [];
  const list = [...artistSongs, ...hits.slice(1).filter((h) => !artistSongs.some((s) => s.id === h.id))];

  return (
    <div className="p-4">
      <nav className="mb-4 flex gap-2">
        {TYPES.map(([t, label]) => (
          <Link key={t} href={`/search?q=${encodeURIComponent(q)}${t === "all" ? "" : `&type=${t}`}`}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${t === type ? "bg-white text-black" : "bg-white/10 hover:bg-white/20"}`}>
            {label}
          </Link>
        ))}
      </nav>

      {didYouMean && (
        <p className="mb-4 px-1 text-sm text-muted">
          Did you mean <Link href={`/search?q=${encodeURIComponent(didYouMean)}`} className="font-bold text-white hover:underline">{didYouMean}</Link>?
        </p>
      )}

      {!hits.length ? (
        <p className="p-2 text-xl font-bold">No results found for &quot;{q}&quot;</p>
      ) : type === "songs" ? (
        <TrackList tracks={of("song").map((h) => h.track!)} heading="Songs" max={30} source={{ type: "search" }} />
      ) : type === "artists" ? (
        <CardRow wrap title="Artists" items={of("artist").map((h) => ({ id: h.id, title: h.title, subtitle: "Artist", href: h.href, image: h.image, round: true }))} />
      ) : type === "playlists" ? (
        <CardRow wrap title="Playlists" items={of("playlist").map((h) => ({ id: h.id, title: h.title, subtitle: `Playlist • ${h.subtitle}`, href: h.href }))} />
      ) : (
        <>
          <TopResult hit={top} tracks={topTracks} />
          {top.kind === "artist" && (
            <CardRow title={`Featuring ${top.title}`} items={featuring.map((p) => ({ id: p.id, title: p.name, subtitle: "Playlist", href: `/playlist/${p.id}` }))} />
          )}
          <div className="mt-6"><ResultList hits={list} /></div>
        </>
      )}
    </div>
  );
}

export const metadata = { title: "Search", robots: { index: false } };

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <>
      {/* iPhone: header không có ô tìm kiếm (tab "Search" mở trang này) → ô tìm kiếm nằm ngay đầu trang */}
      <div className="px-4 pt-4 md:hidden"><Suspense fallback={<div className="h-12 rounded-full bg-elevated" />}><SearchBox /></Suspense></div>
      <Suspense fallback={<ListSkeleton />}><Results searchParams={props.searchParams} /></Suspense>
    </>
  );
}
