import type { PlaySource, PlaySourceType } from "@/domain/types";

/** Một sự kiện nghe gửi lên server; `counted` do server quyết định (S1/S4). */
export type PlayEvent = { sessionId: string; trackId: string; playedMs: number; completed: boolean; sourceType: PlaySourceType; sourceId: string | null };

/** Hai mẫu `currentTime` cách nhau quá ngần này (giây) = tua / nhảy, không cộng vào thời gian nghe. */
export const MAX_STEP_SEC = 2.5;
/** Phiên ngắn hơn ngần này (ms) là nhiễu, bỏ; từ đó tới < 60s vẫn ghi làm tín hiệu skip. */
export const MIN_PLAYED_MS = 2000;
/** Bài chỉ được coi là "nghe hết" khi thời gian nghe liên tục phủ ít nhất tỉ lệ này của bài: nghe 10s rồi tua tới cuối ≠ nghe hết. */
export const COMPLETE_RATIO = 0.8;

type Session = { sessionId: string; trackId: string; durationSec: number; sourceType: PlaySourceType; sourceId: string | null; last: number | null; ms: number };

/**
 * Máy trạng thái đo một phiên nghe một bài (thuần, không đụng DOM).
 * played_ms = tổng các bước `currentTime` liên tục (0 < Δ ≤ 2.5s): tạm dừng không cộng (currentTime đứng yên), tua tới / lui thì bước nhảy bị bỏ.
 * Dùng: start() khi bài bắt đầu, progress(currentTime) mỗi timeupdate, finish(completed) khi đổi bài / hết bài / đóng tab.
 */
export function createPlayTracker(newId: () => string = () => crypto.randomUUID()) {
  let s: Session | null = null;

  return {
    get active() { return s !== null; },
    get trackId() { return s?.trackId ?? null; },

    /** Mở phiên mới (phiên đang mở bị bỏ không ghi — nơi gọi nên finish() trước). */
    start(trackId: string, durationSec: number, source?: PlaySource | null) {
      const withId = source?.type === "playlist" || source?.type === "artist";
      s = { sessionId: newId(), trackId, durationSec: Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0, sourceType: source?.type ?? "other", sourceId: withId ? source?.id ?? null : null, last: null, ms: 0 };
    },

    /** Mẫu `currentTime` (giây); `durationSec` nếu đã biết thêm (metadata nạp sau lúc start). */
    progress(currentTimeSec: number, durationSec?: number) {
      if (!s || !Number.isFinite(currentTimeSec)) return;
      if (durationSec !== undefined && Number.isFinite(durationSec) && durationSec > 0) s.durationSec = durationSec;
      if (s.last !== null) {
        const d = currentTimeSec - s.last;
        if (d > 0 && d <= MAX_STEP_SEC) s.ms += d * 1000;
      }
      s.last = currentTimeSec;
    },

    /** Đóng phiên → sự kiện cần gửi, hoặc null (không có phiên / < 2s). `completed` = bài vừa phát tới hết (còn phải nghe đủ COMPLETE_RATIO mới được công nhận). */
    finish(completed: boolean): PlayEvent | null {
      const cur = s;
      s = null;
      if (!cur) return null;
      const playedMs = Math.round(cur.ms);
      if (playedMs < MIN_PLAYED_MS) return null;
      const full = completed && cur.durationSec > 0 && playedMs >= cur.durationSec * 1000 * COMPLETE_RATIO;
      return { sessionId: cur.sessionId, trackId: cur.trackId, playedMs, completed: full, sourceType: cur.sourceType, sourceId: cur.sourceId };
    },
  };
}
