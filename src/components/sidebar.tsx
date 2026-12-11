import Link from "next/link";
import { Suspense } from "react";
import CreateMenu from "@/components/create-menu";
import LibraryList from "@/components/library-list";
import { LibrarySkeleton } from "@/components/skeleton";

export default function Sidebar() {
  return (
    <aside className="flex w-[22rem] shrink-0 flex-col rounded-lg bg-panel">
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <h2 className="text-base font-bold">Your Library</h2>
        <Suspense fallback={<div className="h-9 w-24 rounded-full bg-elevated" />}><CreateMenu /></Suspense>
      </div>
      <Suspense fallback={<LibrarySkeleton />}><LibraryList /></Suspense>
      <nav aria-label="Legal" className="flex flex-wrap gap-x-4 gap-y-1 px-5 py-3 text-xs text-muted">
        <Link href="/terms" className="hover:text-white hover:underline">Terms</Link>
        <Link href="/privacy" className="hover:text-white hover:underline">Privacy</Link>
        <Link href="/refund" className="hover:text-white hover:underline">Refunds</Link>
      </nav>
    </aside>
  );
}
