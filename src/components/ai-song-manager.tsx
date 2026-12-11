"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash } from "@phosphor-icons/react/dist/ssr";
import { deleteAiSong } from "@/app/(app)/ai-music/actions";
import { toast } from "@/stores/toast-store";

/** Xoá bài AI của mình (cần xác nhận một bước, vì xoá cả file + khỏi playlist). Gập sẵn để không rối trang. */
export default function AiSongManager({ songs }: { songs: { id: string; title: string }[] }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!songs.length) return null;

  const remove = async (id: string) => {
    setBusy(true);
    const r = await deleteAiSong(id);
    setBusy(false);
    setConfirm(null);
    if (!r.ok) return toast(r.error ?? "Couldn't delete the song");
    toast("Song deleted");
    router.refresh();
  };

  return (
    <details className="mx-6 mb-8 rounded-lg bg-white/5 text-sm">
      <summary className="cursor-pointer px-4 py-3 font-bold text-muted hover:text-white">Manage songs</summary>
      <ul className="px-4 pb-3">
        {songs.map((s) => (
          <li key={s.id} className="flex items-center gap-3 border-t border-white/5 py-2.5">
            <span className="min-w-0 flex-1 truncate">{s.title}</span>
            {confirm === s.id ? (
              <span className="shrink-0 space-x-3">
                <button disabled={busy} onClick={() => remove(s.id)} className="font-bold text-red-400 disabled:opacity-50">{busy ? "Deleting…" : "Delete forever"}</button>
                <button disabled={busy} onClick={() => setConfirm(null)} className="text-muted hover:text-white">Cancel</button>
              </span>
            ) : <button aria-label={`Delete ${s.title}`} onClick={() => setConfirm(s.id)} className="shrink-0 text-muted hover:text-red-400"><Trash size={18} /></button>}
          </li>
        ))}
      </ul>
    </details>
  );
}
