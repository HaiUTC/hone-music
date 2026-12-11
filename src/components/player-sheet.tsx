"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { CaretDown, MicrophoneStage, MonitorPlay, Pause, Play, Queue, Repeat, RepeatOnce, Shuffle, SkipBack, SkipForward } from "@phosphor-icons/react/dist/ssr";
import Cover from "@/components/cover";
import LikeButton from "@/components/like-button";
import Slider from "@/components/slider";
import { useAddPanel } from "@/stores/add-panel-store";
import { useClock } from "@/stores/clock-store";
import { useMobilePlayer } from "@/stores/mobile-player-store";
import { usePlayer } from "@/stores/player-store";
import { useRightPanel, type RightPanel } from "@/stores/right-panel-store";

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const on = (active: boolean) => (active ? "!text-brand" : "");
const btn = "tap text-muted hover:text-white disabled:opacity-40";

/** Trình phát toàn màn hình trên iPhone: bìa lớn, tua, điều khiển, và 3 nút mở Lyrics / Queue / Now playing (các panel đó tự thành toàn màn hình phủ lên đây). */
export default function PlayerSheet() {
  const open = useMobilePlayer((s) => s.open);
  const hide = useMobilePlayer((s) => s.hide);
  const { queue, index, playing, shuffle, repeat, toggle, next, prev, toggleShuffle, cycleRepeat } = usePlayer();
  const track = queue[index];
  const time = useClock((s) => s.time);
  const dur = useClock((s) => s.duration);
  const panel = useRightPanel((s) => s.panel);
  const pathname = usePathname();

  useEffect(() => { hide(); }, [pathname, hide]); // sang trang khác (vd. bấm tên nghệ sĩ) → thu lại
  useEffect(() => { if (!track) hide(); }, [track, hide]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !useRightPanel.getState().panel) hide(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open, hide]);

  if (!open || !track) return null;

  const seek = (v: number) => useClock.getState().seek?.(v);
  const restartOrPrev = () => (time > 3 ? seek(0) : prev());
  const togglePanel = (p: RightPanel) => () => { useAddPanel.getState().close(); useRightPanel.getState().toggle(p); };

  return (
    <div role="dialog" aria-modal="true" aria-label="Now playing" className="fixed inset-0 z-40 flex flex-col bg-gradient-to-b from-[#404040] via-[#1a1a1a] to-black pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:hidden">
      <div className="flex h-14 shrink-0 items-center justify-between px-4">
        <button aria-label="Close player" onClick={hide} className="tap -ml-1 p-1 text-white"><CaretDown size={28} /></button>
        <p className="text-sm font-bold">Now playing</p>
        <span className="size-8" />
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pb-4">
        <div className="my-auto w-full py-2">
          <Cover src={track.cover} className="mx-auto w-[min(100%,40dvh)] shadow-2xl shadow-black/60" />
          <div className="mt-6 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-bold">{track.title}</h2>
              <Link href={track.artistHref} className="block truncate text-muted hover:text-white">{track.artist}</Link>
            </div>
            <LikeButton trackId={track.id} title={track.title} size={28} className="tap" />
          </div>

          <div className="mt-4">
            <Slider label="Seek" value={time} max={dur} className="w-full" onChange={(v) => { seek(v); useClock.getState().setTime(v); }} />
            <div className="mt-1 flex justify-between text-xs text-muted tabular-nums"><span>{fmt(time)}</span><span>{fmt(dur)}</span></div>
          </div>

          <div className="mt-2 flex items-center justify-between">
            <button aria-label="Shuffle" aria-pressed={shuffle} onClick={toggleShuffle} className={`${btn} ${on(shuffle)}`}><Shuffle size={26} /></button>
            <button aria-label="Previous" onClick={restartOrPrev} className={`${btn} !text-white`}><SkipBack weight="fill" size={34} /></button>
            <button aria-label={playing ? "Pause" : "Play"} onClick={toggle} className="flex size-16 items-center justify-center rounded-full bg-white text-black active:scale-95">
              {playing ? <Pause weight="fill" size={30} /> : <Play weight="fill" size={30} />}
            </button>
            <button aria-label="Next" onClick={() => next()} className={`${btn} !text-white`}><SkipForward weight="fill" size={34} /></button>
            <button aria-label="Repeat" onClick={cycleRepeat} className={`${btn} ${on(repeat !== "off")}`}>{repeat === "one" ? <RepeatOnce size={26} /> : <Repeat size={26} />}</button>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-around border-t border-white/10 px-6 py-3">
        <button aria-label="Lyrics" aria-pressed={panel === "lyrics"} onClick={togglePanel("lyrics")} className={`${btn} ${on(panel === "lyrics")}`}><MicrophoneStage size={26} /></button>
        <button aria-label="Now playing details" aria-pressed={panel === "now-playing"} onClick={togglePanel("now-playing")} className={`${btn} ${on(panel === "now-playing")}`}><MonitorPlay size={26} /></button>
        <button aria-label="Queue" aria-pressed={panel === "queue"} onClick={togglePanel("queue")} className={`${btn} ${on(panel === "queue")}`}><Queue size={26} /></button>
      </div>
    </div>
  );
}
