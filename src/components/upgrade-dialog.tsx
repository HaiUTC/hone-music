"use client";

import Link from "next/link";
import { useRef } from "react";
import { Crown, X } from "@phosphor-icons/react/dist/ssr";
import { useDismiss } from "@/hooks/use-dismiss";
import { useUpgrade } from "@/stores/upgrade-store";

/** Hộp thoại "bài / tính năng này dành cho Premium" → dẫn tới tab Premium (qua lối tắt /premium). Mount một lần trong AppLayout. */
export default function UpgradeDialog() {
  const { open, reason, hide } = useUpgrade();
  const card = useRef<HTMLDivElement>(null);
  useDismiss(card, open, hide);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
      <div ref={card} role="dialog" aria-label="Premium required" className="w-full max-w-sm rounded-lg bg-[#282828] p-6 text-center shadow-2xl">
        <div className="mb-2 flex justify-end"><button aria-label="Close" onClick={hide} className="text-muted hover:text-white"><X size={22} /></button></div>
        <Crown size={44} weight="fill" className="mx-auto text-brand" />
        <h2 className="mt-3 text-xl font-bold">Premium required</h2>
        <p className="mt-2 text-sm text-muted">{reason ?? "This is for Premium members."} Upgrade to listen to the full catalog.</p>
        <Link href="/premium" onClick={hide} className="mt-5 inline-block rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105">See Premium plans</Link>
        <button onClick={hide} className="mt-3 block w-full text-sm text-muted hover:text-white hover:underline">Not now</button>
      </div>
    </div>
  );
}
