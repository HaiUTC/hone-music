"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, X } from "@phosphor-icons/react/dist/ssr";
import { useAdminPreview } from "@/stores/admin-preview-store";

const mmss = (s: number) => (Number.isFinite(s) && s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");

/** Thanh nghe thử gọn ở đáy trang quản trị. Chỉ có một thẻ <audio>; không ghi lượt nghe. */
export default function AdminPreviewBar() {
  const { current, playing, toggle, stop } = useAdminPreview();
  const audio = useRef<HTMLAudioElement>(null);
  const [time, setTime] = useState({ at: 0, total: 0 });

  useEffect(() => {
    const a = audio.current;
    if (!a || !current) return;
    a.src = current.src;
    setTime({ at: 0, total: 0 });
    if (useAdminPreview.getState().playing) a.play().catch(() => useAdminPreview.setState({ playing: false }));
  }, [current]);
  useEffect(() => {
    const a = audio.current;
    if (!a || !current) return;
    if (playing) a.play().catch(() => useAdminPreview.setState({ playing: false })); else a.pause();
  }, [playing, current]);

  return (
    <>
      <audio ref={audio} preload="metadata" onTimeUpdate={(e) => setTime({ at: e.currentTarget.currentTime, total: e.currentTarget.duration })} onLoadedMetadata={(e) => setTime({ at: 0, total: e.currentTarget.duration })} onEnded={stop} />
      {current && (
        <div role="region" aria-label="Preview player" className="flex shrink-0 items-center gap-4 border-t border-white/10 bg-black px-4 py-2.5">
          <button aria-label={playing ? "Pause preview" : "Play preview"} onClick={toggle} className="flex size-9 items-center justify-center rounded-full bg-white text-black hover:scale-105">
            {playing ? <Pause weight="fill" size={16} /> : <Play weight="fill" size={16} />}
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{current.title}</p>
            <p className="truncate text-xs text-muted">Preview{current.artist ? ` · ${current.artist}` : ""} — not counted in stats</p>
          </div>
          <input aria-label="Seek" type="range" min={0} max={Math.max(1, Math.floor(time.total) || 1)} value={Math.min(Math.floor(time.at), Math.floor(time.total) || 0)}
            onChange={(e) => { if (audio.current) audio.current.currentTime = Number(e.target.value); }} className="slider hidden w-64 sm:block"
            style={{ "--pct": `${time.total ? (time.at / time.total) * 100 : 0}%` } as React.CSSProperties} />
          <span className="hidden w-24 text-right text-xs text-muted tabular-nums sm:block">{mmss(time.at)} / {mmss(time.total)}</span>
          <button aria-label="Close preview" onClick={stop} className="text-muted hover:text-white"><X size={18} /></button>
        </div>
      )}
    </>
  );
}
