"use client";

import Link from "next/link";
import { useState } from "react";
import { CaretDown, CaretUp, X } from "@phosphor-icons/react/dist/ssr";
import Cover from "@/components/cover";
import SmartQueueBlock from "@/components/smart-queue-block";
import TrackMenuButton from "@/components/track-menu-button";
import type { PlayerTrack } from "@/domain/types";
import { useRecentTracks } from "@/hooks/use-recent-tracks";
import { useEntitlement } from "@/stores/entitlement-store";
import { usePlayer } from "@/stores/player-store";
import { useUpgrade } from "@/stores/upgrade-store";
import { isLocked } from "@/use-cases/is-locked";
import { useRightPanel } from "@/stores/right-panel-store";
import { openTrackMenuAt } from "@/stores/track-menu-store";
import { RIGHT_PANEL } from "@/components/right-panel-shell";

type Tab = "queue" | "recent";
const TABS: [Tab, string][] = [["queue", "Queue"], ["recent", "Recently played"]];

/** Cột bên phải do nút Queue mở, có hai tab: Queue (bài đang phát + sắp phát) và Recently played (đã nghe gần đây). */
export default function QueuePanel() {
  const open = useRightPanel((s) => s.panel === "queue");
  const close = useRightPanel((s) => s.close);
  const hasTrack = usePlayer((s) => s.queue.length > 0);
  const [tab, setTab] = useState<Tab>("queue");
  if (!open || !hasTrack) return null;

  return (
    <aside aria-label="Queue" className={RIGHT_PANEL}>
      <div className="flex items-center justify-between gap-2 p-4 pb-2">
        <div role="tablist" className="flex gap-1">
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={`rounded-full px-3 py-1.5 text-sm font-bold ${tab === id ? "bg-white/10 text-white" : "text-muted hover:text-white"}`}>{label}</button>
          ))}
        </div>
        <button aria-label="Close" onClick={close} className="text-muted hover:text-white"><X size={20} /></button>
      </div>
      <div role="tabpanel" className="flex-1 overflow-y-auto p-4 pt-2">{tab === "queue" ? <QueueTab /> : <RecentTab />}</div>
    </aside>
  );
}

/** Kéo thả / nút lên-xuống của một dòng "sắp phát". `drop` = vạch chỉ chỗ sẽ thả (trên hoặc dưới dòng này). */
type Reorder = {
  first: boolean; last: boolean; onUp: () => void; onDown: () => void;
  drop: "above" | "below" | null;
  onDragStart: (e: React.DragEvent) => void; onDragOver: (e: React.DragEvent) => void; onDrop: (e: React.DragEvent) => void; onDragEnd: () => void;
};

function Row({ track, current, onPlay, onRemove, reorder }: { track: PlayerTrack; current?: boolean; onPlay: () => void; onRemove?: () => void; reorder?: Reorder }) {
  const locked = isLocked(track, useEntitlement((s) => s.isPremium)); // bài Premium + người Free: mờ như bị vô hiệu hoá, bấm → dialog nâng cấp
  const showUpgrade = useUpgrade((s) => s.show);
  return (
    <li onContextMenu={(e) => openTrackMenuAt(e, track)} title={locked ? "Premium only" : undefined}
      draggable={!!reorder} onDragStart={reorder?.onDragStart} onDragOver={reorder?.onDragOver} onDrop={reorder?.onDrop} onDragEnd={reorder?.onDragEnd}
      className={`group flex items-center gap-1 rounded border-y-2 border-transparent ${reorder?.drop === "above" ? "!border-t-brand" : ""} ${reorder?.drop === "below" ? "!border-b-brand" : ""} ${locked ? "opacity-45" : "hover:bg-hover"}`}>
      <button onClick={locked ? () => showUpgrade(`“${track.title}” is for Premium members.`) : onPlay} className={`flex min-w-0 flex-1 items-center gap-3 p-2 text-left ${locked ? "cursor-not-allowed" : "cursor-pointer"}`}>
        <Cover src={track.cover} className="size-12 shrink-0" />
        <span className="min-w-0">
          <span className={`block truncate text-sm ${current ? "text-brand" : ""}`}>{track.title}</span>
          <span className="block truncate text-xs text-muted">{track.artist}</span>
        </span>
      </button>
      {reorder && (
        <span className="flex flex-col opacity-0 group-hover:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
          <button aria-label={`Move ${track.title} up`} disabled={reorder.first} onClick={reorder.onUp} className="text-muted hover:text-white disabled:opacity-30 disabled:hover:text-muted"><CaretUp size={14} weight="bold" /></button>
          <button aria-label={`Move ${track.title} down`} disabled={reorder.last} onClick={reorder.onDown} className="text-muted hover:text-white disabled:opacity-30 disabled:hover:text-muted"><CaretDown size={14} weight="bold" /></button>
        </span>
      )}
      <TrackMenuButton track={track} reveal="group" size={22} className={onRemove ? "" : "mr-2"} />
      {onRemove && <button aria-label={`Remove ${track.title} from queue`} onClick={onRemove} className="tap mr-2 text-muted opacity-0 group-hover:opacity-100 hover:text-white focus-visible:opacity-100 pointer-coarse:opacity-100"><X size={16} /></button>}
    </li>
  );
}

/** Bài đang phát + các bài sắp phát. Bấm bài để phát ngay, ✕ để gỡ khỏi hàng đợi. */
function QueueTab() {
  const { queue, index, playing, jump, remove, clearNext, move } = usePlayer();
  const [drag, setDrag] = useState<{ from: number; over: number | null } | null>(null); // kéo bài sắp phát để đổi thứ tự
  const current = queue[index];
  const upcoming = queue.slice(index + 1);
  return (
    <>
      <h3 className="mb-2 text-sm font-bold text-muted">Now playing</h3>
      <div className="mb-6 flex items-center gap-3 rounded p-2">
        <Cover src={current.cover} className="size-12 shrink-0" />
        <div className="min-w-0">
          <p className={`truncate text-sm ${playing ? "text-brand" : ""}`}>{current.title}</p>
          <Link href={current.artistHref} className="block truncate text-xs text-muted hover:text-white hover:underline">{current.artist}</Link>
        </div>
      </div>

      <SmartQueueBlock />

      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-bold text-muted">Next in queue</h3>
        {upcoming.length > 0 && <button onClick={clearNext} className="text-xs font-bold text-muted hover:text-white hover:underline">Clear queue</button>}
      </div>
      {upcoming.length === 0 ? (
        <p className="text-sm text-muted">Nothing is queued after this song.</p>
      ) : (
        <ul>
          {upcoming.map((t, i) => {
            const at = index + 1 + i;
            const reorder: Reorder = {
              first: at === index + 1, last: at === queue.length - 1,
              onUp: () => move(at, at - 1), onDown: () => move(at, at + 1),
              drop: drag && drag.over === at && drag.from !== at ? (drag.from > at ? "above" : "below") : null,
              onDragStart: (e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(at)); setDrag({ from: at, over: null }); },
              onDragOver: (e) => { if (!drag) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (drag.over !== at) setDrag({ ...drag, over: at }); },
              onDrop: (e) => { e.preventDefault(); if (drag) move(drag.from, at); setDrag(null); },
              onDragEnd: () => setDrag(null),
            };
            return <Row key={`${t.id}-${at}`} track={t} onPlay={() => jump(at)} onRemove={() => remove(at)} reorder={reorder} />;
          })}
        </ul>
      )}
    </>
  );
}

/** Bài đã nghe gần đây của tài khoản này. Bấm bài để phát (hàng đợi = danh sách này, bắt đầu từ bài đó). */
function RecentTab() {
  const currentId = usePlayer((s) => s.queue[s.index]?.id);
  const play = usePlayer((s) => s.play);
  const tracks = useRecentTracks(currentId);
  if (!tracks) return <p className="text-sm text-muted">Loading…</p>;
  if (!tracks.length) return <p className="text-sm text-muted">Songs you listen to will appear here.</p>;
  const playable = tracks.filter((t) => t.src);
  return (
    <ul>
      {tracks.map((t) => <Row key={t.id} track={t} current={t.id === currentId} onPlay={() => t.src && play(playable, playable.findIndex((x) => x.id === t.id), { type: "queue" })} />)}
    </ul>
  );
}
