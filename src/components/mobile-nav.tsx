"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Crown, House, MagnifyingGlass, Books } from "@phosphor-icons/react/dist/ssr";
import { activeTab, MOBILE_TABS, type MobileTab } from "@/use-cases/mobile-nav";

const ICON: Record<MobileTab["key"], typeof House> = { home: House, search: MagnifyingGlass, library: Books, premium: Crown };

/** Thanh tab dưới cùng của iPhone (ẩn từ 768px trở lên, nơi đã có sidebar + header). */
export default function MobileNav() {
  const active = activeTab(usePathname());
  return (
    <nav aria-label="Main" className="pb-safe shrink-0 border-t border-white/10 bg-black md:hidden">
      <ul className="grid grid-cols-4">
        {MOBILE_TABS.map((t) => {
          const Icon = ICON[t.key];
          const on = active === t.key;
          return (
            <li key={t.key}>
              <Link href={t.href} aria-current={on ? "page" : undefined} className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${on ? "text-white" : "text-muted"}`}>
                <Icon size={24} weight={on ? "fill" : "regular"} />
                {t.label === "Your Library" ? "Library" : t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
