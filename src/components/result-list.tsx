"use client";

import Link from "next/link";
import Cover from "@/components/cover";
import type { Hit } from "@/use-cases/search";
import { usePlayer } from "@/stores/player-store";

const BADGE = { artist: "Artist", song: "Song", playlist: "Playlist" };
const row = "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-md p-2 text-left hover:bg-white/10";

/** Danh sách kết quả gộp (bài / playlist / nghệ sĩ) kèm nhãn loại. Bấm bài = phát. */
export default function ResultList({ hits }: { hits: Hit[] }) {
  const { queue, index, play } = usePlayer();
  const songs = hits.filter((h) => h.track?.src).map((h) => h.track!);
  const currentId = queue[index]?.id;

  return (
    <ul>
      {hits.map((h) => {
        const round = h.kind === "artist";
        const body = (
          <>
            <span className="flex min-w-0 items-center gap-3">
              <Cover src={h.image} round={round} person={round} className="size-12 shrink-0" />
              <span className="min-w-0">
                <p className={`truncate ${h.kind === "song" && h.id === currentId ? "text-brand" : ""}`}>{h.title}</p>
                {h.subtitle && <p className="truncate text-sm text-muted">{h.subtitle}</p>}
              </span>
            </span>
            <span className="rounded bg-white/10 px-2 py-0.5 text-xs font-bold text-muted">{BADGE[h.kind]}</span>
          </>
        );
        return (
          <li key={`${h.kind}-${h.id}`}>
            {h.kind === "song" ? (
              <button disabled={!h.track?.src} onClick={() => play(songs, songs.findIndex((s) => s.id === h.id))} className={`${row} disabled:opacity-40`}>{body}</button>
            ) : (
              <Link href={h.href} className={row}>{body}</Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
