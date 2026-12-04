import { Suspense } from "react";
import AddPanel from "@/components/add-panel";
import AppHeader from "@/components/app-header";
import LikesLoader from "@/components/likes-loader";
import LyricsPanel from "@/components/lyrics-panel";
import PlayerBar from "@/components/player-bar";
import Sidebar from "@/components/sidebar";
import Toaster from "@/components/toaster";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <LikesLoader />
      <AppHeader />
      <div className="flex min-h-0 flex-1 gap-2 px-2 pb-2">
        <Sidebar />
        <main className="min-w-0 flex-1 overflow-y-auto rounded-lg bg-gradient-to-b from-[#222] to-panel to-40%">{children}</main>
        <Suspense><AddPanel /></Suspense>
        <LyricsPanel />
      </div>
      <PlayerBar />
      <Toaster />
    </div>
  );
}
