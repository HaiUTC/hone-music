"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MicrophoneStage, MonitorPlay, Pause, Play, Queue, Repeat, RepeatOnce, Shuffle, SkipBack, SkipForward, SpeakerHigh, SpeakerLow, SpeakerX } from "@phosphor-icons/react/dist/ssr";
import Cover from "@/components/cover";
import LikeButton from "@/components/like-button";
import Slider from "@/components/slider";
import { usePlaybackPersistence } from "@/hooks/use-playback-persistence";
import { useUserId } from "@/hooks/use-user-id";
import { useAddPanel } from "@/stores/add-panel-store";
import { useClock } from "@/stores/clock-store";
import { usePlayer } from "@/stores/player-store";
import { useRightPanel, type RightPanel } from "@/stores/right-panel-store";
import { addPlayed } from "@/stores/recently-played";

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const btn = "text-muted hover:text-white disabled:opacity-40 disabled:hover:text-muted";

export default function PlayerBar() {
  const { queue, index, playing, volume, shuffle, repeat, toggle, next, prev, setVolume, toggleShuffle, cycleRepeat } = usePlayer();
  const track = queue[index];
  const audio = useRef<HTMLAudioElement>(null);
  const time = useClock((s) => s.time);
  const setTime = useClock((s) => s.setTime);
  const panel = useRightPanel((s) => s.panel);
  const [dur, setDur] = useState(0);
  const consumePendingSeek = usePlaybackPersistence(audio); // lưu / khôi phục bài đang nghe (IndexedDB)

  // đổi bài → nạp src mới, tự phát nếu đang ở trạng thái playing
  useEffect(() => {
    const a = audio.current;
    if (!a || !track) return;
    a.src = track.src;
    setTime(0);
    if (usePlayer.getState().playing) a.play().catch(() => usePlayer.getState().pause());
  }, [index, track, setTime]);

  useEffect(() => {
    const a = audio.current;
    if (!a || !track) return;
    if (playing) a.play().catch(() => usePlayer.getState().pause());
    else a.pause();
  }, [playing, track]);

  useEffect(() => { if (audio.current) audio.current.volume = volume; }, [volume]);

  // panel lyric tua qua store (không giữ thẻ <audio>)
  useEffect(() => {
    useClock.getState().setSeek((t) => { if (audio.current) audio.current.currentTime = t; setTime(t); });
    return () => useClock.getState().setSeek(null);
  }, [setTime]);

  // hai panel bên phải không mở cùng lúc
  const togglePanel = (p: RightPanel) => () => { useAddPanel.getState().close(); useRightPanel.getState().toggle(p); };

  // ghi nhận bài vừa phát vào "recently played" (dùng cho panel Add to playlist)
  const userId = useUserId();
  useEffect(() => { if (userId && track && playing) void addPlayed(userId, track); }, [userId, track, playing]);

  const restartOrPrev = () => {
    if (audio.current && audio.current.currentTime > 3) audio.current.currentTime = 0;
    else prev();
  };

  // phím media / màn hình khoá
  useEffect(() => {
    if (!track || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    ms.metadata = new MediaMetadata({ title: track.title, artist: track.artist, artwork: track.cover ? [{ src: track.cover }] : [] });
    ms.setActionHandler("play", () => usePlayer.getState().toggle());
    ms.setActionHandler("pause", () => usePlayer.getState().pause());
    ms.setActionHandler("nexttrack", () => usePlayer.getState().next());
    ms.setActionHandler("previoustrack", () => usePlayer.getState().prev());
  }, [track]);

  const onLoaded = (a: HTMLAudioElement) => {
    setDur(a.duration);
    const t = consumePendingSeek(); // thời điểm đã lưu của bài vừa khôi phục
    if (t !== null && t > 0 && t < a.duration) { a.currentTime = t; setTime(t); }
  };

  const onEnded = () => {
    if (repeat === "one" && audio.current) {
      audio.current.currentTime = 0;
      audio.current.play();
    } else next(true);
  };

  const on = (active: boolean) => (active ? "!text-brand" : "");
  const VolumeIcon = volume === 0 ? SpeakerX : volume < 0.5 ? SpeakerLow : SpeakerHigh;

  // chưa có bài nào (chưa phát, chưa có bài đã lưu) → ẩn hẳn thanh player
  if (!track) return null;

  return (
    <footer className="grid h-[72px] grid-cols-[1fr_2fr_1fr] items-center gap-4 px-4">
      <audio ref={audio} preload="auto" onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} onLoadedMetadata={(e) => onLoaded(e.currentTarget)} onEnded={onEnded} />

      <div className="flex min-w-0 items-center gap-3">
        {track && (
          <>
            <Cover src={track.cover} className="size-14 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-sm">{track.title}</p>
              <Link href={track.artistHref} className="block truncate text-xs text-muted hover:text-white hover:underline">{track.artist}</Link>
            </div>
            <LikeButton trackId={track.id} title={track.title} className="ml-2" />
          </>
        )}
      </div>

      <div className="flex flex-col items-center gap-1">
        <div className="flex items-center gap-4">
          <button aria-label="Shuffle" disabled={!track} onClick={toggleShuffle} className={`${btn} ${on(shuffle)}`}><Shuffle size={20} /></button>
          <button aria-label="Previous" disabled={!track} onClick={restartOrPrev} className={btn}><SkipBack weight="fill" size={20} /></button>
          <button aria-label={playing ? "Pause" : "Play"} disabled={!track} onClick={toggle}
            className="flex size-8 items-center justify-center rounded-full bg-white text-black hover:scale-105 disabled:opacity-40 disabled:hover:scale-100">
            {playing ? <Pause weight="fill" size={16} /> : <Play weight="fill" size={16} />}
          </button>
          <button aria-label="Next" disabled={!track} onClick={() => next()} className={btn}><SkipForward weight="fill" size={20} /></button>
          <button aria-label="Repeat" disabled={!track} onClick={cycleRepeat} className={`${btn} ${on(repeat !== "off")}`}>
            {repeat === "one" ? <RepeatOnce size={20} /> : <Repeat size={20} />}
          </button>
        </div>
        <div className="flex w-full max-w-[600px] items-center gap-2 text-xs text-muted">
          <span className="w-10 text-right tabular-nums">{fmt(time)}</span>
          <Slider label="Seek" value={time} max={dur} className="flex-1" onChange={(v) => { if (audio.current) audio.current.currentTime = v; setTime(v); }} />
          <span className="w-10 tabular-nums">{fmt(dur)}</span>
        </div>
      </div>

      <div className="flex items-center justify-end gap-4">
        <button aria-label="Now playing view" aria-pressed={panel === "now-playing"} onClick={togglePanel("now-playing")} className={`${btn} ${on(panel === "now-playing")}`}><MonitorPlay size={20} /></button>
        <button aria-label="Lyrics" aria-pressed={panel === "lyrics"} onClick={togglePanel("lyrics")} className={`${btn} ${on(panel === "lyrics")}`}><MicrophoneStage size={20} /></button>
        <button aria-label="Queue" aria-pressed={panel === "queue"} onClick={togglePanel("queue")} className={`${btn} ${on(panel === "queue")}`}><Queue size={20} /></button>
        <button aria-label="Mute" onClick={() => setVolume(volume === 0 ? 1 : 0)} className={btn}><VolumeIcon size={20} /></button>
        <Slider label="Volume" value={volume} max={1} className="w-24" onChange={setVolume} />
      </div>
    </footer>
  );
}
