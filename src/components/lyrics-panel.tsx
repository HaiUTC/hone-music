"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "@phosphor-icons/react/dist/ssr";
import { supabaseBrowser } from "@/infra/supabase/browser";
import { useClock } from "@/stores/clock-store";
import { usePlayer } from "@/stores/player-store";
import { useRightPanel } from "@/stores/right-panel-store";
import { activeLine, parseLyrics } from "@/use-cases/parse-lrc";

type Loaded = { id: string; text: string | null; source: string | null };
const SOURCE_LABEL: Record<string, string> = { lrclib: "LRCLIB", suno: "Suno" };
const MANUAL_SCROLL_PAUSE_MS = 3000;

/** Cột bên phải: lời bài đang phát. Lyric có mốc thời gian → dòng đang hát sáng + tự cuộn, bấm dòng để tua; chữ thường → hiện nguyên văn. */
export default function LyricsPanel() {
  const open = useRightPanel((s) => s.panel === "lyrics");
  const close = useRightPanel((s) => s.close);
  const track = usePlayer((s) => s.queue[s.index]);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const trackId = track?.id;

  // chỉ tải khi panel mở; lyric nằm cùng hàng `tracks` (RLS tự quyết ai được đọc)
  useEffect(() => {
    if (!open || !trackId) return;
    let stale = false;
    supabaseBrowser().from("tracks").select("lyrics,lyrics_source").eq("id", trackId).maybeSingle()
      .then(({ data }) => { if (!stale) setLoaded({ id: trackId, text: (data?.lyrics as string | null) ?? null, source: (data?.lyrics_source as string | null) ?? null }); });
    return () => { stale = true; };
  }, [open, trackId]);

  if (!open || !track) return null;
  const ready = loaded?.id === track.id ? loaded : null;

  return (
    <aside aria-label="Lyrics" className="flex w-[22rem] shrink-0 animate-[slide-in_0.25s_ease-out] flex-col overflow-hidden rounded-lg bg-panel">
      <div className="flex items-start justify-between gap-3 p-4 pb-2">
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold">{track.title}</h2>
          <p className="truncate text-sm text-muted">{track.artist}</p>
        </div>
        <button aria-label="Close" onClick={close} className="text-muted hover:text-white"><X size={20} /></button>
      </div>
      {ready ? <Body key={track.id} text={ready.text} source={ready.source} /> : <p className="p-4 text-sm text-muted">Loading…</p>}
    </aside>
  );
}

function Body({ text, source }: { text: string | null; source: string | null }) {
  const parsed = useMemo(() => (text?.trim() ? parseLyrics(text) : null), [text]);
  if (!parsed || !parsed.lines.length) return <p className="p-4 text-sm text-muted">No lyrics for this song yet.</p>;
  return (
    <>
      {parsed.synced ? <Synced lines={parsed.lines} /> : <Plain lines={parsed.lines} />}
      {source && SOURCE_LABEL[source] && <p className="p-4 pt-2 text-xs text-muted">Lyrics from {SOURCE_LABEL[source]}</p>}
    </>
  );
}

const line = "block w-full text-left text-2xl leading-snug font-bold";

function Plain({ lines }: { lines: string[] }) {
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-4">
      {lines.map((l, i) => (l ? <p key={i} className={`${line} py-0.5 text-white/90`}>{l}</p> : <div key={i} className="h-5" />))}
    </div>
  );
}

function Synced({ lines }: { lines: { time: number; text: string }[] }) {
  const time = useClock((s) => s.time);
  const seek = useClock((s) => s.seek);
  const active = activeLine(lines, time);
  const box = useRef<HTMLDivElement>(null);
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const pausedUntil = useRef(0); // người dùng tự cuộn → tạm không kéo về dòng đang hát

  useEffect(() => {
    const el = rows.current[active], c = box.current;
    if (!el || !c || Date.now() < pausedUntil.current) return;
    c.scrollTo({ top: el.offsetTop - c.clientHeight / 2 + el.clientHeight / 2, behavior: "smooth" });
  }, [active]);

  const pause = () => { pausedUntil.current = Date.now() + MANUAL_SCROLL_PAUSE_MS; };

  return (
    <div ref={box} onWheel={pause} onTouchMove={pause} className="relative flex-1 overflow-y-auto px-4 py-[30%]">
      {lines.map((l, i) => (
        <button
          key={i}
          ref={(el) => { rows.current[i] = el; }}
          onClick={() => seek?.(l.time)}
          aria-current={i === active ? "true" : undefined}
          className={`${line} cursor-pointer py-1 transition-colors duration-300 hover:text-white ${i === active ? "text-white" : i < active ? "text-white/40" : "text-white/60"}`}
        >
          {l.text || "♪"}
        </button>
      ))}
    </div>
  );
}
