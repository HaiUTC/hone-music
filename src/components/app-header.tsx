import Link from "next/link";
import { Suspense } from "react";
import { House } from "@phosphor-icons/react/dist/ssr";
import Logo from "@/components/logo";
import SearchBox from "@/components/search-box";
import UserMenu from "@/components/user-menu";

export default function AppHeader() {
  return (
    <header className="grid h-14 grid-cols-[1fr_auto] items-center px-4 max-md:px-3 md:grid-cols-[1fr_auto_1fr]">
      <Logo />
      <div className="hidden items-center gap-2 md:flex">
        <Link href="/" aria-label="Home" className="flex size-12 items-center justify-center rounded-full bg-elevated hover:scale-105">
          <House weight="fill" size={24} />
        </Link>
        <div className="w-[clamp(16rem,40vw,474px)]"><Suspense fallback={<div className="h-12 w-full rounded-full bg-elevated" />}><SearchBox /></Suspense></div>
      </div>
      <div className="flex justify-end">
        <Suspense fallback={<div className="size-12 rounded-full bg-elevated" />}><UserMenu /></Suspense>
      </div>
    </header>
  );
}
