import { Suspense } from "react";
import AddPanel from "@/components/add-panel";
import AutoplayBridge from "@/components/autoplay-bridge";
import AppHeader from "@/components/app-header";
import EntitlementLoader from "@/components/entitlement-loader";
import ImmersivePlayer from "@/components/immersive-player";
import LikesLoader from "@/components/likes-loader";
import NowPlayingPanel from "@/components/now-playing-panel";
import LyricsPanel from "@/components/lyrics-panel";
import MobileNav from "@/components/mobile-nav";
import PlayerBar from "@/components/player-bar";
import PlayerSheet from "@/components/player-sheet";
import QueuePanel from "@/components/queue-panel";
import Sidebar from "@/components/sidebar";
import Toaster from "@/components/toaster";
import TrackMenuHost from "@/components/track-menu-host";
import UpgradeDialog from "@/components/upgrade-dialog";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:font-bold focus:text-black">Skip to main content</a>
      <LikesLoader />
      <Suspense><EntitlementLoader /></Suspense>
      <AutoplayBridge />
      <AppHeader />
      <div className="relative flex min-h-0 flex-1 gap-2 px-2 pb-2 max-md:px-0 max-md:pb-0">
        <Sidebar />
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none overflow-y-auto rounded-lg max-md:rounded-none bg-gradient-to-b from-[#222] to-panel to-40%">{children}</main>
        <Suspense><AddPanel /></Suspense>
        <NowPlayingPanel />
        <LyricsPanel />
        <QueuePanel />
      </div>
      <PlayerBar />
      <Suspense fallback={<div className="h-14 shrink-0 md:hidden" />}><MobileNav /></Suspense>
      <Suspense><PlayerSheet /></Suspense>
      <ImmersivePlayer />
      <Toaster />
      <TrackMenuHost />
      <UpgradeDialog />
    </div>
  );
}
