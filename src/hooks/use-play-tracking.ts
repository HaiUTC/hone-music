import { useEffect, type RefObject } from "react";
import { reportPlay } from "@/lib/track-events";
import { usePlayer } from "@/stores/player-store";
import { createPlayTracker } from "@/use-cases/play-tracker";
import { sourceOf } from "@/use-cases/queue-edit";

/**
 * Đo thời gian nghe thật của `<audio>` và báo server khi một phiên nghe kết thúc (đổi bài / hết bài / đóng tab).
 * - Phiên mở lười ở `timeupdate` đầu tiên khi đang phát → repeat-one (sau `ended`) và bài mới tự thành phiên mới.
 * - Đổi bài: theo dõi store (đồng bộ, trước khi player-bar đổi src). React `onEnded` của player-bar chạy trước listener này và gọi next()
 *   → lúc đó `audio.ended` vẫn true nên phiên vẫn được ghi là "nghe hết".
 * - `pagehide` → sendBeacon. Đóng tab đột ngột / trình duyệt di động không bắn pagehide thì mất sự kiện cuối (chấp nhận).
 * `<audio>` chỉ có khi đã có bài, nên effect chạy lại khi hàng đợi chuyển rỗng ↔ có bài.
 */
export function usePlayTracking(audio: RefObject<HTMLAudioElement | null>) {
  const hasTrack = usePlayer((s) => s.queue.length > 0);

  useEffect(() => {
    const a = audio.current;
    if (!a || !hasTrack) return;
    const tracker = createPlayTracker();
    const flush = (completed: boolean, beacon = false) => {
      const ev = tracker.finish(completed);
      if (ev) reportPlay(ev, { beacon });
    };

    // cùng khoá với effect đổi src của player-bar ([index, track]) để phiên khớp với lần nạp bài
    const unsub = usePlayer.subscribe((s, prev) => {
      if (s.index !== prev.index || s.queue[s.index] !== prev.queue[prev.index]) flush(a.ended);
    });
    const onTime = () => {
      if (a.paused) return;
      const s = usePlayer.getState();
      const t = s.queue[s.index];
      if (!t) return;
      if (!tracker.active) tracker.start(t.id, a.duration, sourceOf(t, s.source));
      tracker.progress(a.currentTime, a.duration);
    };
    const onEnded = () => flush(true);
    const onEmptied = () => flush(false);
    const onHide = () => flush(a.ended, true);

    a.addEventListener("timeupdate", onTime);
    a.addEventListener("ended", onEnded);
    a.addEventListener("emptied", onEmptied);
    window.addEventListener("pagehide", onHide);
    return () => {
      unsub();
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("ended", onEnded);
      a.removeEventListener("emptied", onEmptied);
      window.removeEventListener("pagehide", onHide);
      flush(false);
    };
  }, [audio, hasTrack]);
}
