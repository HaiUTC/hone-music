"use client";

import Link from "next/link";
import Cover from "@/components/cover";
import TrackMenuButton from "@/components/track-menu-button";
import type { Hit } from "@/use-cases/search";
import { useEntitlement } from "@/stores/entitlement-store";
import { usePlayer } from "@/stores/player-store";
import { openTrackMenuAt } from "@/stores/track-menu-store";
import { useUpgrade } from "@/stores/upgrade-store";
import { isLocked } from "@/use-cases/is-locked";

const BADGE = { artist: "Artist", song: "Song", playlist: "Playlist" };
const row = "grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-md p-2 text-left hover:bg-white/10";

/** Danh sách kết quả gộp (bài / playlist / nghệ sĩ) kèm nhãn loại. Bấm bài = phát. */
export default function ResultList({ hits }: { hits: Hit[] }) {
  const { queue, index, play } = usePlayer();
  const isPremium = useEntitlement((s) => s.isPremium);
  const showUpgrade = useUpgrade((s) => s.show);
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
                {h.match && h.match.text && (
                  <p className="truncate text-xs text-muted">
                    {h.match.kind === "lyric" ? <><span className="mr-1 font-bold uppercase tracking-wide">Lyrics</span>“{h.match.text}”</> : <span className="italic">{h.match.text}</span>}
                  </p>
                )}
              </span>
            </span>
            <span className="flex items-center gap-2">
              {h.match?.kind === "semantic" && <span className="rounded bg-brand/20 px-2 py-0.5 text-xs font-bold text-brand">AI match</span>}
              <span className="rounded bg-white/10 px-2 py-0.5 text-xs font-bold text-muted">{BADGE[h.kind]}</span>
            </span>
          </>
        );
        return (
          <li key={`${h.kind}-${h.id}`} className="group/row flex items-center gap-1" onContextMenu={h.kind === "song" && h.track ? (e) => openTrackMenuAt(e, h.track!) : undefined}>
            {h.kind === "song" ? (
              <button disabled={!h.track?.src} title={isLocked(h.track, isPremium) ? "Premium only" : undefined}
                onClick={() => (isLocked(h.track, isPremium) ? showUpgrade(`“${h.title}” is for Premium members.`) : play(songs, songs.findIndex((s) => s.id === h.id), { type: "search" }))}
                className={`${row} disabled:opacity-40 ${isLocked(h.track, isPremium) ? "cursor-not-allowed opacity-45 hover:bg-transparent" : ""}`}>{body}</button>
            ) : (
              <Link href={h.href} className={row}>{body}</Link>
            )}
            {h.kind === "song" && h.track ? <TrackMenuButton track={h.track} /> : <span className="w-7 shrink-0" />}
          </li>
        );
      })}
    </ul>
  );
}
