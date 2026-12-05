import type { PlayEvent } from "@/use-cases/play-tracker";
import type { ShareType } from "@/use-cases/share-link";

const URL_EVENTS = "/api/events";

/** Gửi lặng lẽ (fire-and-forget): không throw, không chặn UI, lỗi mạng thì bỏ. `beacon` = đang đóng trang → sendBeacon sống sót qua unload. */
function send(body: unknown, beacon: boolean) {
  try {
    const json = JSON.stringify(body);
    if (beacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function"
      && navigator.sendBeacon(URL_EVENTS, new Blob([json], { type: "application/json" }))) return;
    // redirect manual: chưa đăng nhập thì proxy trả 307 về trang chủ — đừng đi theo
    void fetch(URL_EVENTS, { method: "POST", headers: { "content-type": "application/json" }, body: json, keepalive: true, redirect: "manual" }).catch(() => {});
  } catch (e) {
    if (process.env.NODE_ENV !== "production") console.warn("track-events:", e);
  }
}

/** Báo một phiên nghe vừa kết thúc (server tự quyết định có tính lượt hay không). */
export const reportPlay = (e: PlayEvent, opts: { beacon?: boolean } = {}) => send({ type: "play", ...e }, !!opts.beacon);

/** Báo người đã đăng nhập vừa mở một link được chia sẻ bởi `sharerId`. */
export const reportShareVisit = (e: { entity: ShareType; id: string; sharerId: string }) => send({ type: "share_visit", ...e }, false);
