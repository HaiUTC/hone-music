"use client";

import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Broadcast, ChartLineUp, Lock, MusicNote, MusicNotesPlus, Plus, Sparkle, X } from "@phosphor-icons/react/dist/ssr";
import { createPlaylist } from "@/app/(app)/playlist/actions";
import AiPlaylistModal from "@/components/ai-playlist-modal";
import ChartModal from "@/components/chart-modal";
import RadioModal from "@/components/radio-modal";
import { useDismiss } from "@/hooks/use-dismiss";
import { useEntitlement } from "@/stores/entitlement-store";
import { useUpgrade } from "@/stores/upgrade-store";

function PlaylistItem() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-white/10 disabled:opacity-60">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/10"><MusicNotesPlus size={24} /></span>
      <span>
        <p className="font-bold">Playlist</p>
        <p className="text-sm text-muted">Create a playlist with songs</p>
      </span>
    </button>
  );
}

/** Nút "Create" ở sidebar → popover (Playlist, AI playlist, AI song; admin thêm Chart, Radio). Tự đóng khi chuyển trang. */
export default function CreateMenu({ isAdmin = false }: { isAdmin?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const [ai, setAi] = useState(false);
  const [chart, setChart] = useState(false);
  const [radio, setRadio] = useState(false);
  const isPremium = useEntitlement((s) => s.isPremium);
  const showUpgrade = useUpgrade((s) => s.show);
  const box = useRef<HTMLDivElement>(null);

  useDismiss(box, open, () => setOpenAt(null));

  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpenAt(open ? null : pathname)} aria-expanded={open}
        aria-label="Create" className="flex items-center gap-2 rounded-full bg-elevated px-3 py-2 text-sm font-bold hover:bg-hover max-lg:md:size-11 max-lg:md:justify-center max-lg:md:p-0">
        {open ? <X size={16} /> : <Plus size={16} />}<span className="max-lg:md:hidden">Create</span>
      </button>
      {open && (
        <div className="absolute top-full right-0 z-30 mt-2 w-80 max-w-[calc(100vw-1rem)] rounded-lg md:right-auto md:left-0 bg-[#282828] p-2 shadow-2xl shadow-black/60">
          <form action={createPlaylist}><PlaylistItem /></form>
          <button type="button" title={isPremium === false ? "Premium only" : undefined} onClick={() => { setOpenAt(null); if (isPremium === false) showUpgrade("AI playlists are for Premium members."); else setAi(true); }}
            className={`flex w-full items-center gap-3 rounded-md p-2 text-left ${isPremium === false ? "cursor-not-allowed opacity-45" : "hover:bg-white/10"}`}>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/10"><Sparkle size={24} /></span>
            <span>
              <p className="flex items-center gap-1.5 font-bold">AI playlist{isPremium === false && <Lock size={14} weight="fill" />}</p>
              <p className="text-sm text-muted">Describe a mood, get a playlist</p>
            </span>
          </button>
          <button type="button" title={isPremium === false ? "Premium only" : undefined} onClick={() => { setOpenAt(null); if (isPremium === false) showUpgrade("Creating songs with AI is for Premium members."); else router.push("/ai-music"); }}
            className={`flex w-full items-center gap-3 rounded-md p-2 text-left ${isPremium === false ? "cursor-not-allowed opacity-45" : "hover:bg-white/10"}`}>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/10"><MusicNote size={24} weight="fill" /></span>
            <span>
              <p className="flex items-center gap-1.5 font-bold">AI song{isPremium === false && <Lock size={14} weight="fill" />}</p>
              <p className="text-sm text-muted">Describe a song, get two versions</p>
            </span>
          </button>
          {isAdmin && (
            <button type="button" onClick={() => { setOpenAt(null); setChart(true); }} className="flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-white/10">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/10"><ChartLineUp size={24} weight="bold" /></span>
              <span>
                <p className="font-bold">Chart</p>
                <p className="text-sm text-muted">Top songs, ranked by plays</p>
              </span>
            </button>
          )}
          {isAdmin && (
            <button type="button" onClick={() => { setOpenAt(null); setRadio(true); }} className="flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-white/10">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/10"><Broadcast size={24} weight="bold" /></span>
              <span>
                <p className="font-bold">Radio</p>
                <p className="text-sm text-muted">An artist mixed with similar songs</p>
              </span>
            </button>
          )}
        </div>
      )}
      {ai && <AiPlaylistModal onClose={() => setAi(false)} />}
      {chart && <ChartModal onClose={() => setChart(false)} />}
      {radio && <RadioModal onClose={() => setRadio(false)} />}
    </div>
  );
}
