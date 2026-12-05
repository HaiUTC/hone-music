"use client";

import { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ListPlus, Lock, MinusCircle, PlayCircle, Queue, ShareNetwork, UserCircle } from "@phosphor-icons/react/dist/ssr";
import { removeTrack } from "@/app/(app)/playlist/actions";
import SavePopover from "@/components/save-popover";
import { shareEntity } from "@/lib/share";
import { useAddPanel } from "@/stores/add-panel-store";
import { useEntitlement } from "@/stores/entitlement-store";
import { useLikes } from "@/stores/likes-store";
import { usePlayer } from "@/stores/player-store";
import { toast } from "@/stores/toast-store";
import { useTrackMenu } from "@/stores/track-menu-store";
import { useUpgrade } from "@/stores/upgrade-store";
import { placeMenu, trackMenuItems, type TrackMenuAction } from "@/use-cases/track-menu";

const W = 224, ITEM_H = 40, PAD = 8;
const ICON: Record<TrackMenuAction, typeof Queue> = { queue: Queue, next: PlayCircle, playlist: ListPlus, share: ShareNetwork, artist: UserCircle, remove: MinusCircle };

/** Một menu bài + popover "Add to playlist" cho cả app (mount một lần ở layout). Dòng bài chỉ việc gọi `useTrackMenu.open` / `openTrackMenuAt`. */
export default function TrackMenuHost() {
  const target = useTrackMenu((s) => s.target);
  const picker = useTrackMenu((s) => s.picker);
  const close = useTrackMenu((s) => s.close);
  const isPremium = useEntitlement((s) => s.isPremium);
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);

  const items = useMemo(() => (target ? trackMenuItems(target.track, { isPremium, playlistId: target.playlistId }) : []), [target, isPremium]);
  const pos = useMemo(() => (target ? placeMenu(target.at, { width: W, height: items.length * ITEM_H + PAD }, { width: window.innerWidth, height: window.innerHeight }) : null), [target, items.length]);

  // đóng khi bấm ra ngoài (trừ nút "…" đã mở nó: nút tự đóng), Esc, cuộn, đổi cỡ cửa sổ; mở xong thì focus mục đầu tiên
  useEffect(() => {
    if (!target) return;
    const out = (e: MouseEvent) => { const t = e.target as Node; if (!box.current?.contains(t) && !target.anchor.contains(t)) close(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { close(); target.anchor.focus?.(); } };
    const scroll = (e: Event) => { if (!box.current?.contains(e.target as Node)) close(); };
    document.addEventListener("mousedown", out);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", close);
    box.current?.querySelector<HTMLElement>("[role=menuitem]:not([aria-disabled=true])")?.focus();
    return () => { document.removeEventListener("mousedown", out); document.removeEventListener("keydown", esc); window.removeEventListener("scroll", scroll, true); window.removeEventListener("resize", close); };
  }, [target, close]);

  const run = async (action: TrackMenuAction, state: "ok" | "locked" | "unavailable") => {
    if (!target || state === "unavailable") return;
    const { track, playlistId, anchor } = target;
    if (state === "locked") { close(); return useUpgrade.getState().show(`“${track.title}” is for Premium members.`); }
    if (action === "playlist") return useTrackMenu.getState().openPicker({ trackId: track.id, anchor });
    close();
    if (action === "queue" || action === "next") {
      const empty = usePlayer.getState().queue.length === 0;
      (action === "queue" ? usePlayer.getState().append : usePlayer.getState().playNext)([track]);
      toast(empty ? "Playing" : action === "queue" ? "Added to queue" : "Will play next");
    } else if (action === "share") void shareEntity({ type: "track", id: track.id, title: track.title });
    else if (action === "artist") router.push(track.artistHref);
    else if (action === "remove" && playlistId) {
      const res = await removeTrack(playlistId, track.id);
      if (res.error) toast(res.error); else { useAddPanel.getState().bump(); toast("Removed from this playlist"); }
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const els = [...(box.current?.querySelectorAll<HTMLElement>("[role=menuitem]:not([aria-disabled=true])") ?? [])];
    if (!els.length) return;
    const at = els.indexOf(document.activeElement as HTMLElement);
    els[(at + (e.key === "ArrowDown" ? 1 : -1) + els.length) % els.length].focus();
  };

  return (
    <>
      {target && pos && createPortal(
        <div ref={box} role="menu" aria-label={`Options for ${target.track.title}`} onKeyDown={onKey} onContextMenu={(e) => e.preventDefault()}
          style={{ left: pos.left, top: pos.top, width: W }} className="fixed z-50 rounded-md bg-[#282828] p-1 shadow-2xl shadow-black/60">
          {items.map((it) => {
            const Ic = ICON[it.action];
            const off = it.state === "unavailable";
            return (
              <button key={it.action} role="menuitem" aria-disabled={off} tabIndex={off ? -1 : 0} onClick={() => void run(it.action, it.state)}
                title={it.state === "locked" ? "Premium only" : off ? "Not available to play" : undefined}
                className={`flex h-10 w-full items-center gap-3 rounded-sm px-3 text-left text-sm focus-visible:bg-white/10 focus-visible:outline-none ${off ? "cursor-not-allowed opacity-40" : "hover:bg-white/10"}`}>
                <Ic size={18} className="shrink-0" />
                <span className="flex-1 truncate">{it.label}</span>
                {it.state === "locked" && <Lock size={14} weight="fill" className="shrink-0 text-brand" aria-label="Premium" />}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
      {picker && (
        <SavePopover trackId={picker.trackId} anchor={picker.anchor} onClose={(result) => {
          useTrackMenu.getState().closePicker();
          if (!result) return;
          if (result.liked !== undefined) useLikes.getState().setLiked(picker.trackId, result.liked);
          if (result.message) toast(result.message);
        }} />
      )}
    </>
  );
}
