"use client";

import { useToast } from "@/hooks/use-toast";

/** Ô link Blend (chỉ đọc) + nút Copy. */
export default function BlendLink({ code }: { code: string }) {
  const [toast, toastNode] = useToast();
  const url = () => `${location.origin}/blend/${code}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(url()); toast("Blend link copied to clipboard"); }
    catch { toast("Couldn't copy the link"); }
  };
  return (
    <>
      <div className="flex items-center gap-2">
        <input readOnly aria-label="Blend link" value={`/blend/${code}`} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-md bg-white/10 px-3 py-2 text-sm text-muted" />
        <button onClick={copy} className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-bold text-black hover:scale-105">Copy link</button>
      </div>
      {toastNode}
    </>
  );
}
