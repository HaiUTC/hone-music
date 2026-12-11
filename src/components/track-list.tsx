"use client";

import { useState, type ReactNode } from "react";
import { Clock, Lock, Play } from "@phosphor-icons/react/dist/ssr";
import Cover from "@/components/cover";
import LikeButton from "@/components/like-button";
import PlayButton from "@/components/play-button";
import TrackMenuButton from "@/components/track-menu-button";
import type { ListTrack, PlaySource } from "@/domain/types";
import { useEntitlement } from "@/stores/entitlement-store";
import { openTrackMenuAt } from "@/stores/track-menu-store";
import { useLikes } from "@/stores/likes-store";
import { usePlayer } from "@/stores/player-store";
import { useUpgrade } from "@/stores/upgrade-store";
import { isLocked } from "@/use-cases/is-locked";

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
/** Cột dùng chung cho tiêu đề + dòng bài: # · Title · (Date added) · tim · thời lượng · menu. */
const cols = (dateAdded?: boolean) =>
  `grid items-center gap-2 grid-cols-[minmax(0,1fr)_2rem_2rem] md:gap-4 ${dateAdded ? "md:grid-cols-[2rem_minmax(0,1fr)_minmax(0,10rem)_1.5rem_3rem_1.75rem]" : "md:grid-cols-[2rem_minmax(0,1fr)_1.5rem_3rem_1.75rem]"}`;
const FIRST = 5;
const MAX = 10;

/** heading bỏ trống = không có tiêu đề; all = hiện hết (không "See more"); removeFrom = id playlist → menu "…" của dòng có thêm "Remove from this playlist" (mọi dòng đều có menu "…" / chuột phải); source = nguồn phát cho thống kê (playlist / nghệ sĩ / liked / search); dateAdded = hiện hàng tiêu đề (# · Title · Date added · ⏱) + cột ngày. */
export default function TrackList({ tracks, heading, max = MAX, all, actions, toolbar, removeFrom, dateAdded, source, empty = "No songs yet." }: { tracks: ListTrack[]; heading?: string; max?: number; all?: boolean; actions?: ReactNode; toolbar?: ReactNode; removeFrom?: string; dateAdded?: boolean; source?: PlaySource; empty?: string }) {
  const { queue, index, playing, play } = usePlayer();
  const liked = useLikes((s) => s.ids);
  const isPremium = useEntitlement((s) => s.isPremium);
  const showUpgrade = useUpgrade((s) => s.show);
  const [expanded, setExpanded] = useState(false);
  const playable = tracks.filter((t) => t.src);
  const currentId = queue[index]?.id;
  const shown = all ? tracks : tracks.slice(0, expanded ? max : FIRST);

  return (
    <div className="px-4 pb-2 md:px-6">
      <div className="my-4 flex items-center gap-6">
        <PlayButton tracks={tracks} source={source} />
        {actions}
      </div>
      {toolbar}

      {heading && <h2 className="mb-2 text-2xl font-bold">{heading}</h2>}
      {!tracks.length && !removeFrom && <p className="text-muted">{empty}</p>}
      {dateAdded && tracks.length > 0 && (
        <div className={`${cols(dateAdded)} mb-2 hidden h-9 border-b border-white/10 px-4 text-sm text-muted md:grid`}>
          <span className="text-center">#</span>
          <span>Title</span>
          <span>Date added</span>
          <span />
          <Clock size={18} className="justify-self-end" aria-label="Duration" />
          <span />
        </div>
      )}
      <ol>
        {shown.map((t, i) => {
          const current = t.id === currentId;
          const locked = isLocked(t, isPremium); // bài Premium + người Free: hiện khoá, bấm → dialog nâng cấp (không phát)
          return (
            <li key={t.id} onContextMenu={(e) => openTrackMenuAt(e, t, removeFrom)} title={locked ? "Premium only" : undefined} className={`group/row ${cols(dateAdded)} h-14 rounded px-2 md:px-4 ${locked ? "opacity-45" : "hover:bg-white/10"}`}>
              <button
                disabled={!t.src}
                onClick={() => (locked ? showUpgrade(`“${t.title}” is for Premium members.`) : play(playable, playable.findIndex((x) => x.id === t.id), source))}
                className={`group grid h-full grid-cols-subgrid items-center text-left disabled:opacity-40 md:col-span-2 ${locked ? "cursor-not-allowed" : ""}`}
              >
                <span className="hidden text-center text-muted md:block">
                  <span className="group-hover:hidden">{locked ? <Lock weight="fill" size={14} className="mx-auto text-brand" aria-label="Premium" /> : current && playing ? <Play weight="fill" size={14} className="mx-auto text-brand" /> : i + 1}</span>
                  {locked ? <Lock weight="fill" size={14} className="mx-auto hidden text-white group-hover:block" /> : <Play weight="fill" size={14} className="mx-auto hidden text-white group-hover:block" />}
                </span>
                <span className="flex min-w-0 items-center gap-3">
                  <Cover src={t.cover} className="size-10 shrink-0" />
                  <span className="min-w-0">
                    <p className={`truncate ${current ? "text-brand" : ""}`}>{t.title}</p>
                    <p className="truncate text-sm text-muted">{t.artist}</p>
                  </span>
                </span>
              </button>
              {dateAdded && <span suppressHydrationWarning className="hidden truncate text-sm text-muted md:block">{t.addedAt ? fmtDate(t.addedAt) : ""}</span>}
              <LikeButton trackId={t.id} title={t.title} className={`tap ${liked.has(t.id) ? "" : "opacity-0 focus-visible:opacity-100 group-hover/row:opacity-100 pointer-coarse:opacity-100"}`} />
              <span className="hidden text-right text-sm text-muted tabular-nums md:block">{fmt(t.duration)}</span>
              <TrackMenuButton track={t} playlistId={removeFrom} />
            </li>
          );
        })}
      </ol>
      {!all && tracks.length > FIRST && (
        <button onClick={() => setExpanded(!expanded)} className="mt-2 px-4 py-2 text-sm font-bold text-muted hover:text-white">
          {expanded ? "Show less" : "See more"}
        </button>
      )}
    </div>
  );
}
