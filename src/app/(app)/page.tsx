import { Suspense } from "react";
import HomeSections from "@/components/home-sections";

export default function Home() {
  return (
    <div className="p-5">
      <Suspense><HomeSections /></Suspense>
    </div>
  );
}
