import { useCallback, useEffect, useRef, type RefObject } from "react";
import { supabaseBrowser } from "@/infra/supabase/browser";
import { loadPlayback, savePlayback } from "@/stores/playback-state";
import { usePlayer } from "@/stores/player-store";
import { makeSnapshot, parseSnapshot } from "@/use-cases/playback-snapshot";

const SAVE_EVERY_MS = 5000;
const DEBOUNCE_MS = 400;
/** Tài khoản đã dùng player trong phiên trình duyệt này — đổi tài khoản thì bỏ hàng đợi của người trước. */
let lastUser: string | null = null;

/**
 * Lưu trạng thái nghe nhạc vào IndexedDB và khôi phục khi vào lại (ở trạng thái tạm dừng, đúng bài + đúng thời điểm).
 * - Lưu khi hàng đợi / bài / âm lượng / shuffle / repeat / phát-tạm dừng đổi (debounce), mỗi 5s khi đang phát, và khi ẩn / đóng tab.
 * - Trả `consumePendingSeek()`: thời điểm cần tua tới khi bài khôi phục nạp xong metadata (PlayerBar gọi ở onLoadedMetadata; null = không cần tua).
 */
export function usePlaybackPersistence(audio: RefObject<HTMLAudioElement | null>) {
  const pendingSeek = useRef<number | null>(null);
  const consumePendingSeek = useCallback(() => { const t = pendingSeek.current; pendingSeek.current = null; return t; }, []);

  useEffect(() => {
    let alive = true;
    let userId: string | null = null;

    const save = () => {
      if (!userId) return;
      const s = usePlayer.getState();
      // bài vừa khôi phục chưa tua xong → dùng thời điểm đã lưu, đừng ghi đè bằng 0
      const time = pendingSeek.current ?? audio.current?.currentTime ?? 0;
      const snap = makeSnapshot(s, time);
      if (snap) void savePlayback(userId, snap);
    };

    (async () => {
      const { data: { session } } = await supabaseBrowser().auth.getSession();
      if (!alive || !session) return;
      if (lastUser && lastUser !== session.user.id) usePlayer.setState({ queue: [], index: 0, playing: false });
      lastUser = session.user.id;
      const snap = parseSnapshot(await loadPlayback(session.user.id));
      if (!alive) return;
      userId = session.user.id;
      // người dùng đã bấm phát gì đó trong lúc đang đọc IndexedDB → không đè
      if (snap && !usePlayer.getState().queue.length) {
        pendingSeek.current = snap.time;
        usePlayer.setState({ queue: snap.queue, index: snap.index, volume: snap.volume, shuffle: snap.shuffle, repeat: snap.repeat, playing: false });
      }
    })();

    let timer: ReturnType<typeof setTimeout>;
    const unsub = usePlayer.subscribe(() => { clearTimeout(timer); timer = setTimeout(save, DEBOUNCE_MS); });
    const every = setInterval(() => { if (usePlayer.getState().playing) save(); }, SAVE_EVERY_MS);
    const onHide = () => { if (document.visibilityState === "hidden") save(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", save);

    return () => {
      alive = false;
      unsub(); clearTimeout(timer); clearInterval(every);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", save);
    };
  }, [audio]);

  return consumePendingSeek;
}
