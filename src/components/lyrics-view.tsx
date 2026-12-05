"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabaseBrowser } from "@/infra/supabase/browser";
import { useClock } from "@/stores/clock-store";
import { activeLine, parseLyrics } from "@/use-cases/parse-lrc";

type Loaded = { id: string; text: string | null; source: string | null };
const SOURCE_LABEL: Record<string, string> = { lrclib: "LRCLIB", suno: "Suno" };
const MANUAL_SCROLL_PAUSE_MS = 3000;

/** Tải lời của một bài khi `enabled` (lyric nằm cùng hàng `tracks`, RLS tự quyết ai được đọc). Trả null khi chưa tải xong / đang là bài khác. */
export function useTrackLyrics(trackId: string | undefined, enabled: boolean): Loaded | null {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    if (!enabled || !trackId) return;
    let stale = false;
    supabaseBrowser().from("tracks").select("lyrics,lyrics_source").eq("id", trackId).maybeSingle()
      .then(({ data }) => { if (!stale) setLoaded({ id: trackId, text: (data?.lyrics as string | null) ?? null, source: (data?.lyrics_source as string | null) ?? null }); });
    return () => { stale = true; };
  }, [enabled, trackId]);
  return loaded?.id === trackId ? loaded : null;
}

/** `panel` = cột bên phải (chữ vừa); `full` = toàn màn hình (chữ rất lớn, dòng đang hát nổi bật). */
export type LyricsVariant = "panel" | "full";
const STYLE = {
  panel: { line: "block w-full text-left text-2xl leading-snug font-bold", sub: "mt-0.5 block text-base leading-snug font-normal opacity-75", pad: "px-4", synced: "py-[30%]", empty: "p-4 text-sm text-muted", credit: "p-4 pt-2 text-xs text-muted", gap: "h-5" },
  full: { line: "block w-full text-left text-3xl leading-tight font-bold md:text-5xl", sub: "mt-1 block text-xl leading-snug font-normal opacity-75 md:text-3xl", pad: "px-2 md:px-6", synced: "py-[35%]", empty: "p-4 text-lg text-white/60", credit: "p-4 pt-2 text-xs text-white/50", gap: "h-8" },
} as const;

/** Phần thân hiển thị lời: có mốc thời gian → dòng đang hát sáng + tự cuộn + bấm dòng để tua; chữ thường → nguyên văn; không có → thông báo. */
export function LyricsBody({ text, source, variant = "panel", translation }: { text: string | null; source: string | null; variant?: LyricsVariant; translation?: string[] | null }) {
  const parsed = useMemo(() => (text?.trim() ? parseLyrics(text) : null), [text]);
  const st = STYLE[variant];
  if (!parsed || !parsed.lines.length) return <p className={st.empty}>No lyrics for this song yet.</p>;
  return (
    <>
      {parsed.synced ? <Synced lines={parsed.lines} variant={variant} sub={sameLength(translation, parsed.lines.length)} /> : <Plain lines={parsed.lines} variant={variant} sub={sameLength(translation, parsed.lines.length)} />}
      {source && SOURCE_LABEL[source] && <p className={st.credit}>Lyrics from {SOURCE_LABEL[source]}</p>}
    </>
  );
}

/** Bản dịch chỉ dùng khi KHỚP số dòng với lời đang hiển thị (lời vừa bị sửa thì bỏ qua thay vì hiện sai chỗ). */
const sameLength = (t: string[] | null | undefined, n: number) => (t && t.length === n ? t : null);

function Plain({ lines, variant, sub }: { lines: string[]; variant: LyricsVariant; sub: string[] | null }) {
  const st = STYLE[variant];
  return (
    <div className={`flex-1 overflow-y-auto pb-4 ${st.pad}`}>
      {lines.map((l, i) => (l ? <p key={i} className={`${st.line} py-0.5 text-white/90`}>{l}{sub?.[i] && <span className={st.sub}>{sub[i]}</span>}</p> : <div key={i} className={st.gap} />))}
    </div>
  );
}

function Synced({ lines, variant, sub }: { lines: { time: number; text: string }[]; variant: LyricsVariant; sub: string[] | null }) {
  const st = STYLE[variant];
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
    <div ref={box} onWheel={pause} onTouchMove={pause} className={`relative flex-1 overflow-y-auto ${st.pad} ${st.synced}`}>
      {lines.map((l, i) => (
        <button
          key={i}
          ref={(el) => { rows.current[i] = el; }}
          onClick={() => seek?.(l.time)}
          aria-current={i === active ? "true" : undefined}
          className={`${st.line} cursor-pointer py-1 transition-colors duration-300 hover:text-white ${i === active ? "text-white" : i < active ? "text-white/40" : "text-white/60"}`}
        >
          {l.text || "♪"}
          {sub?.[i] && <span className={st.sub}>{sub[i]}</span>}
        </button>
      ))}
    </div>
  );
}
