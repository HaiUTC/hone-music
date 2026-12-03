"use client";

import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { MusicNotesPlus, Plus, X } from "@phosphor-icons/react/dist/ssr";
import { createPlaylist } from "@/app/(app)/playlist/actions";
import { useDismiss } from "@/hooks/use-dismiss";

function PlaylistItem() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-white/10 disabled:opacity-60">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/10"><MusicNotesPlus size={24} /></span>
      <span>
        <p className="font-bold">Playlist</p>
        <p className="text-sm text-muted">Create a playlist with songs</p>
      </span>
    </button>
  );
}

/** Nút "Create" ở sidebar → popover (hiện chỉ có Playlist). Tự đóng khi chuyển trang. */
export default function CreateMenu() {
  const pathname = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const box = useRef<HTMLDivElement>(null);

  useDismiss(box, open, () => setOpenAt(null));

  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpenAt(open ? null : pathname)} aria-expanded={open}
        className="flex items-center gap-2 rounded-full bg-elevated px-3 py-2 text-sm font-bold hover:bg-hover">
        {open ? <X size={16} /> : <Plus size={16} />}Create
      </button>
      {open && (
        <div className="absolute top-full left-0 z-30 mt-2 w-80 rounded-lg bg-[#282828] p-2 shadow-2xl shadow-black/60">
          <form action={createPlaylist}><PlaylistItem /></form>
        </div>
      )}
    </div>
  );
}
