"use client";

import type { ReactNode } from "react";
import { useToast } from "@/hooks/use-toast";

/** Bấm → copy link mời `/invite/<code>` vào clipboard (ai mở link và bấm Join sẽ thành thành viên). */
export default function InviteButton({ code, label = "Invite collaborators", className, children }: { code: string; label?: string; className?: string; children: ReactNode }) {
  const [toast, toastNode] = useToast();
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${location.origin}/invite/${code}`); toast("Invite link copied to clipboard"); }
    catch { toast("Couldn't copy the link"); }
  };
  return (
    <>
      <button aria-label={label} title={label} onClick={copy} className={className}>{children}</button>
      {toastNode}
    </>
  );
}
