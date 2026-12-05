"use client";

import { X } from "@phosphor-icons/react/dist/ssr";
import { LyricsBody, useTrackLyrics } from "@/components/lyrics-view";
import TranslateMenu, { TranslateStatus } from "@/components/translate-menu";
import { useLyricsTranslation } from "@/hooks/use-lyrics-translation";
import { usePlayer } from "@/stores/player-store";
import { useRightPanel } from "@/stores/right-panel-store";

/** Cột bên phải: lời bài đang phát (phần hiển thị dùng chung với màn hình toàn màn hình: xem `lyrics-view.tsx`). */
export default function LyricsPanel() {
  const open = useRightPanel((s) => s.panel === "lyrics");
  const close = useRightPanel((s) => s.close);
  const track = usePlayer((s) => s.queue[s.index]);
  const ready = useTrackLyrics(track?.id, open); // chỉ tải khi panel mở
  const tr = useLyricsTranslation(track?.id, open && !!ready?.text?.trim()); // chỉ dịch khi đã bật ngôn ngữ và bài có lời

  if (!open || !track) return null;

  return (
    <aside aria-label="Lyrics" className="flex w-[22rem] shrink-0 animate-[slide-in_0.25s_ease-out] flex-col overflow-hidden rounded-lg bg-panel">
      <div className="flex items-start justify-between gap-3 p-4 pb-2">
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold">{track.title}</h2>
          <p className="truncate text-sm text-muted">{track.artist}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1"><TranslateMenu /><button aria-label="Close" onClick={close} className="p-1 text-muted hover:text-white"><X size={20} /></button></div>
      </div>
      <TranslateStatus loading={tr.loading} error={tr.error} className="px-4 pb-2" />
      {ready ? <LyricsBody key={track.id} text={ready.text} source={ready.source} translation={tr.lines} /> : <p className="p-4 text-sm text-muted">Loading…</p>}
    </aside>
  );
}
