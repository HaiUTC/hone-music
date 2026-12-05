"use client";

import { Pause, Play } from "@phosphor-icons/react/dist/ssr";
import type { ListTrack, PlaySource } from "@/domain/types";
import { usePlayer } from "@/stores/player-store";

/** Nút play xanh tròn: phát danh sách, hoặc tạm dừng/tiếp tục nếu danh sách này đang phát. */
type Props = { tracks: ListTrack[]; size?: number; className?: string; /** gọi khi bấm để bắt đầu / tiếp tục phát (không gọi khi tạm dừng) */ onPlay?: () => void; /** nguồn phát (thống kê): playlist / nghệ sĩ / liked… */ source?: PlaySource };

export default function PlayButton({ tracks, size = 56, className = "", onPlay, source }: Props) {
  const { queue, index, playing, play, toggle } = usePlayer();
  const playable = tracks.filter((t) => t.src);
  const currentId = queue[index]?.id;
  const thisList = !!currentId && playable.some((t) => t.id === currentId);
  const Icon = thisList && playing ? Pause : Play;
  return (
    <button
      aria-label={thisList && playing ? "Pause" : "Play"}
      disabled={!playable.length}
      onClick={() => {
        if (!(thisList && playing)) onPlay?.();
        if (thisList) toggle(); else play(playable, 0, source);
      }}
      style={{ width: size, height: size }}
      className={`flex shrink-0 items-center justify-center rounded-full bg-brand text-black hover:scale-105 disabled:opacity-40 disabled:hover:scale-100 ${className}`}
    >
      <Icon weight="fill" size={Math.round(size * 0.43)} />
    </button>
  );
}
