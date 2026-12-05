"use client";

import { ShareNetwork } from "@phosphor-icons/react/dist/ssr";
import { shareEntity } from "@/lib/share";
import type { ShareType } from "@/use-cases/share-link";

/** Nút icon "Share": điện thoại → hộp thoại chia sẻ của hệ điều hành, máy tính → copy link (kèm toast). Link mang ?ref=<mình>. */
export default function ShareButton({ type, id, title, size = 28, className = "" }: { type: ShareType; id: string; title: string; size?: number; className?: string }) {
  return (
    <button aria-label={`Share ${title}`} onClick={() => void shareEntity({ type, id, title })} className={`text-muted hover:text-white ${className}`}>
      <ShareNetwork size={size} />
    </button>
  );
}
