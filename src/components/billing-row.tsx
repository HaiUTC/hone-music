"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CaretRight } from "@phosphor-icons/react/dist/ssr";
import { useFormStatus } from "react-dom";

type Common = { icon: ReactNode; label: string; hint?: string; danger?: boolean };
type Props = Common & ({ href: string } | { action: (formData: FormData) => void | Promise<void>; fields?: Record<string, string> });

const ROW = "flex w-full items-center gap-4 px-4 py-3.5 text-left hover:bg-hover focus-visible:bg-hover";

function Body({ icon, label, hint, danger, busy }: Common & { busy?: boolean }) {
  return (
    <>
      <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-md bg-white/10 ${danger ? "text-red-300" : ""}`}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className={`block font-bold ${danger ? "text-red-300" : ""}`}>{label}</span>
        {(busy || hint) && <span className="block truncate text-sm text-muted">{busy ? "Opening…" : hint}</span>}
      </span>
      <CaretRight size={18} weight="bold" aria-hidden className="shrink-0 text-muted" />
    </>
  );
}

function Submit(props: Common) {
  const { pending } = useFormStatus();
  return <button disabled={pending} aria-busy={pending} className={`${ROW} disabled:cursor-wait disabled:opacity-60`}><Body {...props} busy={pending} /></button>;
}

/** Một dòng trong thẻ "Your Premium" / "Payment": ô icon vuông, nhãn, mũi tên bên phải. Chuyển trang (href) hoặc gửi Server Action (action, ví dụ mở Stripe Portal). */
export default function BillingRow(props: Props) {
  const { icon, label, hint, danger } = props;
  if ("href" in props) return <Link href={props.href} className={ROW}><Body icon={icon} label={label} hint={hint} danger={danger} /></Link>;
  return (
    <form action={props.action}>
      {Object.entries(props.fields ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Submit icon={icon} label={label} hint={hint} danger={danger} />
    </form>
  );
}
