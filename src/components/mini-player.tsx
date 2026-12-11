"use client";

import { Pause, Play } from "@phosphor-icons/react/dist/ssr";
import Cover from "@/components/cover";
import LikeButton from "@/components/like-button";
import type { PlayerTrack } from "@/domain/types";
import { useMobilePlayer } from "@/stores/mobile-player-store";

/** Thanh player thu gọn của iPhone (đặt trên thanh tab): ảnh bìa + tên bài, tim, play/pause, vạch tiến độ. Chạm vào bài → mở trình phát toàn màn hình. */
export default function MiniPlayer({ track, playing, toggle, time, dur }: { track: PlayerTrack; playing: boolean; toggle: () => void; time: number; dur: number }) {
  const show = useMobilePlayer((s) => s.show);
  const pct = dur ? Math.min(100, (time / dur) * 100) : 0;
  return (
    <div className="mx-2 mb-2 md:hidden">
      <div className="relative flex items-center gap-1 overflow-hidden rounded-lg bg-[#2a2a2a] p-2 pr-3">
        <button onClick={show} aria-label={`Open player: ${track.title} by ${track.artist}`} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <Cover src={track.cover} className="size-11 shrink-0" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold">{track.title}</span>
            <span className="block truncate text-xs text-muted">{track.artist}</span>
          </span>
        </button>
        <LikeButton trackId={track.id} title={track.title} className="tap mx-1" />
        <button aria-label={playing ? "Pause" : "Play"} onClick={toggle} className="tap flex size-10 shrink-0 items-center justify-center rounded-full text-white">
          {playing ? <Pause weight="fill" size={26} /> : <Play weight="fill" size={26} />}
        </button>
        <span aria-hidden className="absolute inset-x-2 bottom-0 h-0.5 rounded bg-white/20"><span className="block h-full rounded bg-white" style={{ width: `${pct}%` }} /></span>
      </div>
    </div>
  );
}
