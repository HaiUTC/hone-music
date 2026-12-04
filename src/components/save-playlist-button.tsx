"use client";

import { useOptimistic, useTransition } from "react";
import { CheckCircle, PlusCircle } from "@phosphor-icons/react/dist/ssr";
import { savePlaylist, unsavePlaylist } from "@/app/(app)/playlist/actions";
import { toast } from "@/stores/toast-store";

/** Nút "+" tròn cạnh Play: lưu playlist của người khác vào Your Library (chỉ nghe); đã lưu → dấu ✓ xanh, bấm lại để bỏ lưu. */
export default function SavePlaylistButton({ id, saved }: { id: string; saved: boolean }) {
  const [shown, setShown] = useOptimistic(saved);
  const [, start] = useTransition();
  const click = () => start(async () => {
    setShown(!shown);
    const res = await (shown ? unsavePlaylist(id) : savePlaylist(id));
    toast(res.error ?? (shown ? "Removed from Your Library" : "Saved to Your Library"));
  });
  return (
    <button aria-label={shown ? "Remove from Your Library" : "Save to Your Library"} aria-pressed={shown} title={shown ? "Remove from Your Library" : "Save to Your Library"} onClick={click}
      className={`hover:scale-110 ${shown ? "text-brand" : "text-muted hover:text-white"}`}>
      {shown ? <CheckCircle weight="fill" size={32} /> : <PlusCircle size={32} />}
    </button>
  );
}
