"use client";

import { useEffect, useRef } from "react";
import { Pause, Play, SkipBack, SkipForward, X } from "@phosphor-icons/react/dist/ssr";
import Cover from "@/components/cover";
import { LyricsBody, useTrackLyrics } from "@/components/lyrics-view";
import Slider from "@/components/slider";
import TranslateMenu, { TranslateStatus } from "@/components/translate-menu";
import { useLyricsTranslation } from "@/hooks/use-lyrics-translation";
import { useClock } from "@/stores/clock-store";
import { useImmersive } from "@/stores/immersive-store";
import { usePlayer } from "@/stores/player-store";
import { trapTab } from "@/use-cases/immersive";

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const FOCUSABLE = "button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex='-1'])";

/**
 * Lyrics toàn màn hình (Premium): ảnh bìa phóng to + làm mờ chuyển động nhẹ làm nền (CSS thuần, tắt khi người dùng bật "giảm chuyển động"),
 * lời chữ rất lớn (dòng đang hát sáng, tự cuộn, bấm để tua), nút phát / bài trước / sau + thanh tua. Esc hoặc ✕ để đóng.
 */
export default function ImmersivePlayer() {
  const open = useImmersive((s) => s.open);
  const hide = useImmersive((s) => s.hide);
  const track = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.playing);
  const toggle = usePlayer((s) => s.toggle);
  const next = usePlayer((s) => s.next);
  const prev = usePlayer((s) => s.prev);
  const time = useClock((s) => s.time);
  const duration = useClock((s) => s.duration);
  const seek = useClock((s) => s.seek);
  const lyrics = useTrackLyrics(track?.id, open && !!track);
  const tr = useLyricsTranslation(track?.id, open && !!track && !!lyrics?.text?.trim());
  const box = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const shown = open && !!track;

  // mở: focus nút đóng, Esc đóng, Tab quay vòng trong hộp thoại; đóng: trả focus về nút đã mở nó
  useEffect(() => {
    if (!shown) return;
    const opener = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return hide();
      if (e.key !== "Tab") return;
      const items = [...(box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
      const target = trapTab(items, items.includes(document.activeElement as HTMLElement) ? (document.activeElement as HTMLElement) : null, e.shiftKey);
      if (target) { e.preventDefault(); target.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); opener?.focus?.(); };
  }, [shown, hide]);

  if (!shown || !track) return null;
  const restartOrPrev = () => (time > 3 && seek ? seek(0) : prev());

  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label="Full screen lyrics" className="fixed inset-0 z-40 flex h-dvh flex-col overflow-hidden bg-black text-white">
      {/* nền: bìa phóng to + mờ; không có bìa → màu trơn */}
      <div aria-hidden className="absolute inset-0 overflow-hidden bg-gradient-to-br from-[#2a2a2a] to-black">
        {track.cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={track.cover} alt="" className="size-full object-cover opacity-70 blur-3xl motion-safe:animate-[drift_40s_ease-in-out_infinite_alternate]" />
        )}
        <div className="absolute inset-0 bg-black/45" />
      </div>

      <div className="relative flex items-start justify-between gap-4 p-4 md:p-6">
        <div className="min-w-0 md:hidden">
          <p className="truncate font-bold">{track.title}</p>
          <p className="truncate text-sm text-white/70">{track.artist}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <TranslateMenu className="[&>button]:bg-black/30 [&>button]:text-white" />
          <button ref={closeBtn} aria-label="Close full screen lyrics" onClick={hide} className="rounded-full bg-black/30 p-2 hover:bg-black/50"><X size={24} /></button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 gap-8 px-4 md:px-12">
        <div className="hidden w-[32%] shrink-0 flex-col items-start justify-center gap-5 md:flex">
          <Cover src={track.cover} className="w-full max-w-sm shadow-2xl shadow-black/60" />
          <div className="min-w-0">
            <p className="line-clamp-2 text-3xl font-black">{track.title}</p>
            <p className="mt-1 truncate text-lg text-white/70">{track.artist}</p>
          </div>
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <TranslateStatus loading={tr.loading} error={tr.error} className="px-6 pb-2" />
          {lyrics ? <LyricsBody key={track.id} text={lyrics.text} source={lyrics.source} variant="full" translation={tr.lines} /> : <p className="p-4 text-lg text-white/60">Loading…</p>}
        </div>
      </div>

      <div className="relative flex flex-col items-center gap-2 p-4 md:p-6">
        <div className="flex w-full max-w-2xl items-center gap-3 text-xs text-white/70">
          <span className="w-10 text-right tabular-nums">{fmt(time)}</span>
          <Slider label="Seek" value={time} max={duration} className="flex-1" onChange={(v) => seek?.(v)} />
          <span className="w-10 tabular-nums">{fmt(duration)}</span>
        </div>
        <div className="flex items-center gap-6">
          <button aria-label="Previous" onClick={restartOrPrev} className="text-white/80 hover:text-white"><SkipBack weight="fill" size={28} /></button>
          <button aria-label={playing ? "Pause" : "Play"} onClick={toggle} className="flex size-14 items-center justify-center rounded-full bg-white text-black hover:scale-105">
            {playing ? <Pause weight="fill" size={26} /> : <Play weight="fill" size={26} />}
          </button>
          <button aria-label="Next" onClick={() => next()} className="text-white/80 hover:text-white"><SkipForward weight="fill" size={28} /></button>
        </div>
      </div>
    </div>
  );
}
