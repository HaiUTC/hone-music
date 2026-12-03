"use client";

import { useEffect, useState, type ReactNode } from "react";

/** Thông báo nhỏ dưới màn hình, tự tắt sau 2,5s. Dùng: `const [toast, node] = useToast(); toast("…"); … {node}`. */
export function useToast(): readonly [(message: string) => void, ReactNode] {
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 2500);
    return () => clearTimeout(t);
  }, [message]);
  const node = message ? <div role="status" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black shadow-xl">{message}</div> : null;
  return [setMessage, node] as const;
}
