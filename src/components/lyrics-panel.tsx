"use client";

import { X } from "@phosphor-icons/react/dist/ssr";
import { LyricsBody, useTrackLyrics } from "@/components/lyrics-view";
import { usePlayer } from "@/stores/player-store";
import { useRightPanel } from "@/stores/right-panel-store";

/** Cột bên phải: lời bài đang phát (phần hiển thị dùng chung với màn hình toàn màn hình: xem `lyrics-view.tsx`). */
export default function LyricsPanel() {
  const open = useRightPanel((s) => s.panel === "lyrics");
  const close = useRightPanel((s) => s.close);
  const track = usePlayer((s) => s.queue[s.index]);
  const ready = useTrackLyrics(track?.id, open); // chỉ tải khi panel mở

  if (!open || !track) return null;

  return (
    <aside aria-label="Lyrics" className="flex w-[22rem] shrink-0 animate-[slide-in_0.25s_ease-out] flex-col overflow-hidden rounded-lg bg-panel">
      <div className="flex items-start justify-between gap-3 p-4 pb-2">
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold">{track.title}</h2>
          <p className="truncate text-sm text-muted">{track.artist}</p>
        </div>
        <button aria-label="Close" onClick={close} className="text-muted hover:text-white"><X size={20} /></button>
      </div>
      {ready ? <LyricsBody key={track.id} text={ready.text} source={ready.source} /> : <p className="p-4 text-sm text-muted">Loading…</p>}
    </aside>
  );
}
