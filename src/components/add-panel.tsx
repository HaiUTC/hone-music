"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { X } from "@phosphor-icons/react/dist/ssr";
import SongPicker from "@/components/song-picker";
import { useAddPanel } from "@/stores/add-panel-store";
import { useLyricsPanel } from "@/stores/lyrics-panel-store";

/** Cột bên phải "Add to playlist" (trượt vào). Tự ẩn khi rời trang playlist đó. */
export default function AddPanel() {
  const pathname = usePathname();
  const { playlistId, close } = useAddPanel();
  useEffect(() => { if (playlistId) useLyricsPanel.getState().close(); }, [playlistId]); // hai panel bên phải không mở cùng lúc
  if (!playlistId || pathname !== `/playlist/${playlistId}`) return null;

  return (
    <aside aria-label="Add to playlist" className="flex w-[22rem] shrink-0 animate-[slide-in_0.25s_ease-out] flex-col overflow-y-auto rounded-lg bg-panel p-4">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-bold">Add to playlist</h2>
        <button aria-label="Close" onClick={close} className="text-muted hover:text-white"><X size={20} /></button>
      </div>
      <SongPicker key={playlistId} playlistId={playlistId} />
    </aside>
  );
}
