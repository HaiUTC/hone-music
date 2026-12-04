"use client";

import { useToastStore } from "@/stores/toast-store";

export default function Toaster() {
  const message = useToastStore((s) => s.message);
  return message ? <div role="status" className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black shadow-xl">{message}</div> : null;
}
