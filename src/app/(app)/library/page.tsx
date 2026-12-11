import { Suspense } from "react";
import CreateMenu from "@/components/create-menu";
import LibraryList from "@/components/library-list";
import { LibrarySkeleton } from "@/components/skeleton";

export const metadata = { title: "Your Library" };

/** Thư viện trên iPhone (sidebar bị ẩn dưới 768px nên thư viện thành một trang riêng, mở từ tab "Library"). */
export default function LibraryPage() {
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center justify-between px-4 pt-5 pb-3">
        <h1 className="text-2xl font-bold">Your Library</h1>
        <Suspense fallback={<div className="h-9 w-24 rounded-full bg-elevated" />}><CreateMenu /></Suspense>
      </div>
      <Suspense fallback={<LibrarySkeleton />}><LibraryList full /></Suspense>
    </div>
  );
}
