import Link from "next/link";
import Cover from "@/components/cover";
import RecentPlayButton from "@/components/recent-play-button";
import type { ListTrack } from "@/domain/types";
import type { Hit } from "@/use-cases/search";

const LABEL = { artist: "Artist", song: "Song", playlist: "Playlist" };

/** Thẻ kết quả nổi bật nhất; bấm vào thẻ → trang chi tiết, nút xanh → phát. */
export default function TopResult({ hit, tracks }: { hit: Hit; tracks: ListTrack[] }) {
  return (
    <div data-top={hit.kind} className="relative flex items-center gap-4 rounded-lg bg-white/10 p-5 hover:bg-white/15">
      {hit.href && <Link href={hit.href} aria-label={hit.title} className="absolute inset-0 rounded-lg" />}
      <Cover src={hit.image} round={hit.kind === "artist"} person={hit.kind === "artist"} className="pointer-events-none size-[72px] shrink-0" />
      <div className="pointer-events-none min-w-0 flex-1">
        <p className="truncate text-3xl font-bold">{hit.title}</p>
        <p className="mt-1 truncate text-muted">{hit.kind === "artist" ? LABEL.artist : `${LABEL[hit.kind]} • ${hit.subtitle}`}</p>
      </div>
      {tracks.length > 0 && <RecentPlayButton hit={hit} tracks={tracks} className="relative" />}
    </div>
  );
}
