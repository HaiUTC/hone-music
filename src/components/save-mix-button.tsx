"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusCircle } from "@phosphor-icons/react/dist/ssr";
import { saveMixAsPlaylist } from "@/app/(app)/made-for-you/actions";
import { toast } from "@/stores/toast-store";

/** "+" cạnh Play: lưu mix này thành playlist riêng của bạn rồi mở nó. */
export default function SaveMixButton({ kind }: { kind: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const click = () => start(async () => {
    const res = await saveMixAsPlaylist(kind);
    if (res.error || !res.id) return toast(res.error ?? "Couldn't save the playlist");
    toast("Saved as a playlist");
    router.push(`/playlist/${res.id}`);
  });
  return (
    <button aria-label="Save as playlist" title="Save as playlist" disabled={pending} onClick={click} className="text-muted hover:scale-110 hover:text-white disabled:opacity-50">
      <PlusCircle size={32} />
    </button>
  );
}
