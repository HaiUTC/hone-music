"use client";

import { useState } from "react";
import { DotsThree } from "@phosphor-icons/react/dist/ssr";
import type { PlayerTrack } from "@/domain/types";
import { useTrackMenu } from "@/stores/track-menu-store";

// Tailwind cần thấy nguyên văn các lớp này, nên không ghép chuỗi.
const REVEAL = { row: "opacity-0 group-hover/row:opacity-100 pointer-coarse:opacity-100", group: "opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100", always: "" } as const;

/**
 * "…" ở cuối dòng bài → mở menu bài (Add to queue · Play next · Add to playlist · Share · Go to artist · Remove).
 * `reveal`: chỉ hiện khi rê chuột vào dòng (`row` = dòng có lớp `group/row`, `group` = lớp `group`); đang mở menu thì luôn hiện. Bấm lần nữa để đóng.
 */
export default function TrackMenuButton({ track, playlistId, reveal = "row", size = 28, className = "" }: { track: PlayerTrack; playlistId?: string | null; reveal?: keyof typeof REVEAL; size?: number; className?: string }) {
  const [el, setEl] = useState<HTMLButtonElement | null>(null);
  const open = useTrackMenu((s) => !!el && s.target?.anchor === el);
  return (
    <button
      ref={setEl}
      aria-label={`More options for ${track.title}`} aria-haspopup="menu" aria-expanded={open}
      onClick={(e) => {
        const st = useTrackMenu.getState();
        if (st.target?.anchor === e.currentTarget) return st.close();
        st.open({ track, at: { rect: e.currentTarget.getBoundingClientRect() }, anchor: e.currentTarget, playlistId });
      }}
      className={`tap shrink-0 text-muted hover:text-white focus-visible:opacity-100 ${open ? "" : REVEAL[reveal]} ${className}`}
    ><DotsThree weight="bold" size={size} /></button>
  );
}
