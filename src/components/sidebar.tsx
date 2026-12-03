import { Suspense } from "react";
import CreateMenu from "@/components/create-menu";
import LibraryList from "@/components/library-list";

export default function Sidebar() {
  return (
    <aside className="flex w-[22rem] shrink-0 flex-col rounded-lg bg-panel">
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <h2 className="text-base font-bold">Your Library</h2>
        <Suspense fallback={<div className="h-9 w-24 rounded-full bg-elevated" />}><CreateMenu /></Suspense>
      </div>
      <Suspense fallback={<div className="flex-1" />}><LibraryList /></Suspense>
    </aside>
  );
}
