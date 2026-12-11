"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowsOut, Lock, MicrophoneStage, MonitorPlay, Pause, Play, Queue, Repeat, RepeatOnce, Shuffle, SkipBack, SkipForward, SpeakerHigh, SpeakerLow, SpeakerX } from "@phosphor-icons/react/dist/ssr";
import Cover from "@/components/cover";
import MiniPlayer from "@/components/mini-player";
import LikeButton from "@/components/like-button";
import Slider from "@/components/slider";
import { usePlaybackPersistence } from "@/hooks/use-playback-persistence";
import { usePlayTracking } from "@/hooks/use-play-tracking";
import { useUserId } from "@/hooks/use-user-id";
import { useAddPanel } from "@/stores/add-panel-store";
import { useClock } from "@/stores/clock-store";
import { useEntitlement } from "@/stores/entitlement-store";
import { useImmersive } from "@/stores/immersive-store";
import { usePlayer } from "@/stores/player-store";
import { useRightPanel, type RightPanel } from "@/stores/right-panel-store";
import { addPlayed } from "@/stores/recently-played";
import { toast } from "@/stores/toast-store";
import { useUpgrade } from "@/stores/upgrade-store";
import { IMMERSIVE_UPGRADE_REASON, immersiveAccess } from "@/use-cases/immersive";

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const btn = "tap text-muted hover:text-white disabled:opacity-40 disabled:hover:text-muted";

export default function PlayerBar() {
  const { queue, index, playing, volume, shuffle, repeat, toggle, next, prev, setVolume, toggleShuffle, cycleRepeat } = usePlayer();
  const track = queue[index];
  const audio = useRef<HTMLAudioElement>(null);
  const time = useClock((s) => s.time);
  const setTime = useClock((s) => s.setTime);
  const panel = useRightPanel((s) => s.panel);
  const premium = useEntitlement((s) => s.isPremium);
  const [dur, setDur] = useState(0);
  const consumePendingSeek = usePlaybackPersistence(audio); // lưu / khôi phục bài đang nghe (IndexedDB)
  usePlayTracking(audio); // đo thời gian nghe thật → /api/events
  const failures = useRef(0); // số bài lỗi liên tiếp: ≥ 3 thì dừng, không lướt hết hàng đợi
  const retriedFor = useRef<string | null>(null); // bài đã thử xin link mới 1 lần (token Worker hết hạn giữa chừng)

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
    failures.current = 0;
    setDur(a.duration);
    useClock.getState().setDuration(a.duration);
    const t = consumePendingSeek(); // thời điểm đã lưu của bài vừa khôi phục
    if (t !== null && t > 0 && t < a.duration) { a.currentTime = t; setTime(t); }
  };

  // <audio> báo lỗi: dò xem vì sao (redirect:"manual" → 302 là "link tốt nhưng tải hỏng / hết hạn"; 403 = cần Premium; 401 = hết phiên)
  const onError = async () => {
    const a = audio.current;
    const st = usePlayer.getState();
    const cur = st.queue[st.index];
    if (!a || !a.error || !cur || !cur.src) return;
    const at = a.currentTime;
    let why: "retry" | "premium" | "signin" | "other" = "other";
    if (cur.src.startsWith("/api/stream/")) {
      try {
        const r = await fetch(cur.src, { redirect: "manual", cache: "no-store" });
        if (r.type === "opaqueredirect") why = "retry";
        else if (r.status === 403) why = "premium";
        else if (r.status === 401) why = "signin";
      } catch { /* mạng lỗi → coi như lỗi thường */ }
    }
    const now = usePlayer.getState();
    if (now.queue[now.index]?.id !== cur.id) return; // trong lúc dò đã chuyển bài
    if (why === "retry" && retriedFor.current !== cur.id) {
      retriedFor.current = cur.id; // xin link mới (token mới) và phát tiếp đúng giây cũ, đúng 1 lần
      a.addEventListener("loadedmetadata", () => { if (at > 0 && at < a.duration) a.currentTime = at; }, { once: true });
      a.src = cur.src;
      a.play().catch(() => usePlayer.getState().pause());
      return;
    }
    if (why === "premium") { useEntitlement.getState().set(false); toast("Premium required to play this song"); }
    else toast(why === "signin" ? "Please sign in again" : `Can't play “${cur.title}”`);
    failures.current += 1;
    if (failures.current >= 3) { failures.current = 0; now.pause(); } else now.next(true);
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
    <>
      <audio ref={audio} preload="auto" onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} onLoadedMetadata={(e) => onLoaded(e.currentTarget)} onEnded={onEnded} onError={onError} />
      <MiniPlayer track={track} playing={playing} toggle={toggle} time={time} dur={dur} />
      {/* ≥ 768px: thanh đầy đủ. 768–1023px (iPad dọc) bỏ nút tắt tiếng + thanh âm lượng (iPad chỉnh âm lượng bằng nút cứng) */}
      <footer className="hidden h-[72px] grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] items-center gap-4 px-4 md:grid lg:grid-cols-[1fr_2fr_1fr]">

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
        <button aria-label="Full screen lyrics" title={premium === false ? "Premium only" : "Full screen lyrics"}
          onClick={() => (immersiveAccess(premium) === "open" ? useImmersive.getState().show() : useUpgrade.getState().show(IMMERSIVE_UPGRADE_REASON))}
          className={`${btn} relative ${premium === false ? "opacity-60" : ""}`}>
          <ArrowsOut size={20} />{premium === false && <Lock size={9} weight="fill" className="absolute -top-1 -right-1 text-brand" />}
        </button>
        <button aria-label="Mute" onClick={() => setVolume(volume === 0 ? 1 : 0)} className={`${btn} hidden lg:block`}><VolumeIcon size={20} /></button>
        <Slider label="Volume" value={volume} max={1} className="hidden w-24 lg:block" onChange={setVolume} />
      </div>
    </footer>
    </>
  );
}
