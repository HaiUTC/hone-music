import { Suspense } from "react";
import HomeSections from "@/components/home-sections";
import { HomeSkeleton } from "@/components/skeleton";

export default function Home() {
  return (
    <div className="p-3 md:p-5">
      <Suspense fallback={<HomeSkeleton />}><HomeSections /></Suspense>
    </div>
  );
}
