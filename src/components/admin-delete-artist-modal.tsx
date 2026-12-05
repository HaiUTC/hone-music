"use client";

import { useEffect, useRef, useState } from "react";
import { deleteArtist, getArtistDeleteImpact } from "@/app/(admin)/admin/artists/actions";
import { useDismiss } from "@/hooks/use-dismiss";
import { toast } from "@/stores/toast-store";

type Impact = { songs: number; playlists: number; likes: number };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Xác nhận xoá nghệ sĩ còn bài: cho thấy sẽ mất những gì rồi mới xoá hết. */
export default function DeleteArtistModal({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  const [impact, setImpact] = useState<Impact | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  useDismiss(card, true, onClose);

  useEffect(() => {
    getArtistDeleteImpact(id).then((r) => (r.error ? setError(r.error) : setImpact(r as Impact)));
  }, [id]);

  const confirm = async () => {
    setBusy(true);
    const r = await deleteArtist(id, { withSongs: true });
    if (r.error) { setError(r.error); setBusy(false); return; }
    toast(`Deleted ${name} and ${plural(impact?.songs ?? 0, "song")}`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div ref={card} role="dialog" aria-label="Delete artist" className="w-full max-w-md rounded-lg bg-[#282828] p-6 text-left shadow-2xl">
        <h2 className="text-xl font-bold">Delete {name} and all their songs?</h2>
        {impact ? (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">
            <li><b className="text-white">{plural(impact.songs, "song")}</b> and their audio files will be deleted permanently.</li>
            <li>They&apos;ll disappear from <b className="text-white">{plural(impact.playlists, "playlist")}</b> and <b className="text-white">{plural(impact.likes, "like")}</b>.</li>
            <li>This can&apos;t be undone.</li>
          </ul>
        ) : !error && <p className="mt-3 text-sm text-muted">Checking what will be deleted…</p>}
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <div className="mt-5 flex justify-end gap-3">
          <button onClick={onClose} className="rounded-full px-5 py-2 text-sm font-bold text-muted hover:text-white">Cancel</button>
          <button onClick={confirm} disabled={!impact || busy} className="rounded-full bg-red-500 px-5 py-2 text-sm font-bold text-white hover:bg-red-400 disabled:opacity-50">
            {busy ? "Deleting…" : "Delete everything"}
          </button>
        </div>
      </div>
    </div>
  );
}
