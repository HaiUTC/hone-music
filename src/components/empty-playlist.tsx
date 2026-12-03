"use client";

import { useState } from "react";
import { X } from "@phosphor-icons/react/dist/ssr";
import SongPicker from "@/components/song-picker";

/** Playlist còn trống: mục "Let's find something for your playlist" với ô tìm bài (đóng được). */
export default function EmptyPlaylist({ id }: { id: string }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <section className="mx-6 mt-4 border-t border-white/10 pt-8 pb-8">
      <div className="flex items-start justify-between">
        <h2 className="text-2xl font-bold">Let&apos;s find something for your playlist</h2>
        <button aria-label="Dismiss" onClick={() => setHidden(true)} className="text-muted hover:text-white"><X size={24} /></button>
      </div>
      <SongPicker playlistId={id} className="mt-4 max-w-xl" />
    </section>
  );
}
