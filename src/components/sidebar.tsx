import Link from "next/link";
import { Suspense } from "react";
import CreateMenuSlot from "@/components/create-menu-slot";
import LibraryList from "@/components/library-list";
import { LibrarySkeleton } from "@/components/skeleton";

export default function Sidebar() {
  return (
    <aside aria-label="Your Library" className="hidden shrink-0 flex-col rounded-lg bg-panel md:flex md:w-[5.25rem] lg:w-72 xl:w-[22rem]">
      <div className="flex items-center justify-between px-4 pt-4 pb-3 max-lg:justify-center max-lg:px-2">
        <h2 className="text-base font-bold max-lg:sr-only">Your Library</h2>
        <Suspense fallback={<div className="h-9 w-24 rounded-full bg-elevated" />}><CreateMenuSlot /></Suspense>
      </div>
      <Suspense fallback={<LibrarySkeleton />}><LibraryList /></Suspense>
      <nav aria-label="Legal" className="flex flex-wrap gap-x-4 gap-y-1 px-5 py-3 text-xs text-muted max-lg:hidden">
        <Link href="/terms" className="hover:text-white hover:underline">Terms</Link>
        <Link href="/privacy" className="hover:text-white hover:underline">Privacy</Link>
        <Link href="/refund" className="hover:text-white hover:underline">Refunds</Link>
      </nav>
    </aside>
  );
}
