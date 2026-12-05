"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

/** Nút submit của <form action={serverAction}>: khoá lại + đổi chữ trong lúc đang gửi (tránh bấm hai lần khi chờ Stripe). */
export default function PendingButton({ children, pending: pendingLabel = "Please wait…", className }: { children: ReactNode; pending?: string; className?: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} aria-busy={pending} className={`${className ?? ""} disabled:cursor-wait disabled:opacity-60`}>{pending ? pendingLabel : children}</button>;
}
