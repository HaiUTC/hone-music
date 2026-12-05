"use client";

import type { ReactNode } from "react";
import { Lock } from "@phosphor-icons/react/dist/ssr";
import { useEntitlement } from "@/stores/entitlement-store";
import { useUpgrade } from "@/stores/upgrade-store";

/**
 * Bọc một tính năng chỉ dành cho Premium: người Free thấy nó mờ + ổ khoá, bấm vào ra dialog nâng cấp (không chạy tính năng).
 * Chưa biết quyền (null) → hiện bình thường. Đây chỉ là UX: server vẫn phải tự kiểm Premium (requirePremium).
 */
export default function PremiumGate({ children, label }: { children: ReactNode; label?: string }) {
  const isPremium = useEntitlement((s) => s.isPremium);
  const show = useUpgrade((s) => s.show);
  if (isPremium !== false) return <>{children}</>;
  return (
    <span className="relative inline-flex">
      <span aria-hidden inert className="pointer-events-none opacity-50">{children}</span>
      <button type="button" aria-label={`${label ?? "This feature"} is for Premium members`} title="Premium" onClick={() => show(label ? `${label} is for Premium members.` : null)} className="absolute inset-0 flex cursor-pointer items-center justify-center rounded text-white">
        <Lock size={16} weight="fill" />
      </button>
    </span>
  );
}
