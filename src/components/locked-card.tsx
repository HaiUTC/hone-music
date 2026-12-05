"use client";

import { Lock } from "@phosphor-icons/react/dist/ssr";
import Cover from "@/components/cover";
import { useUpgrade } from "@/stores/upgrade-store";

/** Thẻ chỉ dành cho Premium, hiện cho người Free: mờ + ổ khoá, bấm → dialog nâng cấp (không đi đâu cả). */
export default function LockedCard({ title, subtitle }: { title: string; subtitle: string }) {
  const show = useUpgrade((s) => s.show);
  return (
    <button type="button" title="Premium only" onClick={() => show(`${title} is for Premium members.`)} className="cursor-not-allowed rounded-md p-3 text-left opacity-45">
      <span className="relative block">
        <Cover className="w-full shadow-lg shadow-black/50" />
        <span className="absolute inset-0 flex items-center justify-center"><Lock size={32} weight="fill" /></span>
      </span>
      <p className="mt-3 truncate font-bold">{title}</p>
      <p className="mt-1 line-clamp-2 text-sm text-muted">{subtitle}</p>
    </button>
  );
}
