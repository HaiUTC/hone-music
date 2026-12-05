/** Menu bài (chuột phải / "…"): mục nào hiện, mục nào bị khoá, và đặt menu ở đâu cho khỏi tràn màn hình. Thuần logic. */
import { isLocked, type Lockable } from "./is-locked";

export type TrackMenuAction = "queue" | "next" | "playlist" | "share" | "artist" | "remove";
/** ok = bấm được · locked = bài Premium + người Free (bấm → dialog nâng cấp) · unavailable = chưa có file nghe được (mờ, không bấm). */
export type ItemState = "ok" | "locked" | "unavailable";
export type TrackMenuItem = { action: TrackMenuAction; label: string; state: ItemState };

type MenuTrack = Lockable & { src: string; artistHref?: string | null };

/**
 * Các mục của menu một bài, theo thứ tự hiển thị.
 * - "Add to queue" / "Play next": cần phát được; bài Premium với người Free → `locked`; chưa có file → `unavailable`.
 * - "Add to playlist" / "Share": luôn bấm được (lưu / gửi link không cần nghe bài).
 * - "Go to artist": chỉ khi bài có trang nghệ sĩ.
 * - "Remove from this playlist": chỉ khi menu mở từ trong một playlist (`playlistId`).
 */
export function trackMenuItems(track: MenuTrack, opts: { isPremium: boolean | null | undefined; playlistId?: string | null }): TrackMenuItem[] {
  const play: ItemState = !track.src ? "unavailable" : isLocked(track, opts.isPremium) ? "locked" : "ok";
  const items: TrackMenuItem[] = [
    { action: "queue", label: "Add to queue", state: play },
    { action: "next", label: "Play next", state: play },
    { action: "playlist", label: "Add to playlist", state: "ok" },
    { action: "share", label: "Share", state: "ok" },
  ];
  if (track.artistHref) items.push({ action: "artist", label: "Go to artist", state: "ok" });
  if (opts.playlistId) items.push({ action: "remove", label: "Remove from this playlist", state: "ok" });
  return items;
}

export type Point = { x: number; y: number };
export type Rect = { left: number; right: number; top: number; bottom: number };
export type Size = { width: number; height: number };

/**
 * Vị trí góc trên-trái của menu. Chuột phải: menu mở tại con trỏ; nút "…": menu căn mép PHẢI của nút, ngay dưới nút.
 * Không đủ chỗ bên dưới / bên phải thì lật lên / sang trái; luôn nằm trọn trong màn hình (cách mép `margin`).
 */
export function placeMenu(at: { point: Point } | { rect: Rect }, menu: Size, view: Size, margin = 8): { left: number; top: number } {
  let left: number, top: number;
  if ("point" in at) {
    left = at.point.x;
    top = at.point.y;
    if (left + menu.width > view.width - margin) left = at.point.x - menu.width; // lật sang trái con trỏ
    if (top + menu.height > view.height - margin) top = at.point.y - menu.height; // lật lên trên con trỏ
  } else {
    left = at.rect.right - menu.width;
    top = at.rect.bottom + 4;
    if (top + menu.height > view.height - margin) top = at.rect.top - menu.height - 4; // lật lên trên nút
  }
  const clamp = (v: number, size: number, max: number) => Math.max(margin, Math.min(v, max - size - margin));
  return { left: clamp(left, menu.width, view.width), top: clamp(top, menu.height, view.height) };
}
