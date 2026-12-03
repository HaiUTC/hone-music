"use client";

import { useCallback, useRef, useState } from "react";
import { DotsThree, MinusCircle } from "@phosphor-icons/react/dist/ssr";
import { removeTrack } from "@/app/(app)/playlist/actions";
import { useDismiss } from "@/hooks/use-dismiss";
import { useAddPanel } from "@/stores/add-panel-store";

/** "…" ở cuối dòng bài trong playlist → Remove from this playlist. */
export default function TrackRowMenu({ playlistId, trackId, title }: { playlistId: string; trackId: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);

  const remove = async () => {
    const res = await removeTrack(playlistId, trackId);
    if (res.error) setError(res.error);
    else { setOpen(false); useAddPanel.getState().bump(); }
  };

  return (
    <div ref={box} className="relative">
      <button aria-label={`More options for ${title}`} aria-expanded={open} onClick={() => setOpen(!open)}
        className={`text-muted hover:text-white focus-visible:opacity-100 group-hover/row:opacity-100 ${open ? "" : "opacity-0"}`}><DotsThree weight="bold" size={28} /></button>
      {open && (
        <div role="menu" className="absolute top-full right-0 z-30 mt-1 w-64 rounded-md bg-[#282828] p-1 shadow-2xl shadow-black/60">
          <button role="menuitem" onClick={remove} className="flex w-full items-center gap-3 rounded-sm px-3 py-2.5 text-left text-sm hover:bg-white/10"><MinusCircle size={18} />Remove from this playlist</button>
          {error && <p className="px-3 pb-2 text-xs text-red-400">{error}</p>}
        </div>
      )}
    </div>
  );
}
