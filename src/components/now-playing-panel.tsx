"use client";

import Link from "next/link";
import { X } from "@phosphor-icons/react/dist/ssr";
import Cover from "@/components/cover";
import LikeButton from "@/components/like-button";
import { Bar } from "@/components/skeleton";
import { useArtistInfo } from "@/hooks/use-artist-info";
import { useTrackAbout } from "@/hooks/use-track-about";
import { usePlayer } from "@/stores/player-store";
import { useRightPanel } from "@/stores/right-panel-store";

/** Cột bên phải "Now playing": ảnh bìa lớn, tên bài + nghệ sĩ, thẻ About this song (phân tích AI đã lưu), thẻ About the artist, thẻ Next in queue. */
export default function NowPlayingPanel() {
  const open = useRightPanel((s) => s.panel === "now-playing");
  const close = useRightPanel((s) => s.close);
  const hasTrack = usePlayer((s) => s.queue.length > 0);
  if (!open || !hasTrack) return null;

  return (
    <aside aria-label="Now playing" className="flex w-[22rem] shrink-0 animate-[slide-in_0.25s_ease-out] flex-col overflow-hidden rounded-lg bg-panel">
      <div className="flex items-center justify-between p-4 pb-2">
        <h2 className="text-base font-bold">Now playing</h2>
        <button aria-label="Close" onClick={close} className="text-muted hover:text-white"><X size={20} /></button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-4"><Details /></div>
    </aside>
  );
}

function Details() {
  const { queue, index, jump } = usePlayer();
  const track = queue[index], next = queue[index + 1];
  const { info, loading } = useArtistInfo(track.artistHref);
  const { about, loading: aboutLoading } = useTrackAbout(track.id);

  return (
    <>
      {/* bài chưa có ảnh bìa → dùng ảnh nghệ sĩ */}
      <Cover src={track.cover ?? info?.image} className="w-full shadow-2xl shadow-black/50" />
      <div className="mt-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-2xl leading-tight font-bold break-words">{track.title}</h3>
          <Link href={track.artistHref} className="mt-1 block truncate text-muted hover:text-white hover:underline">{track.artist}</Link>
        </div>
        <LikeButton trackId={track.id} title={track.title} className="mt-1 shrink-0" />
      </div>

      {aboutLoading && <div className="mt-6 space-y-3 rounded-lg bg-elevated p-4"><Bar className="h-4 w-36" /><Bar className="h-3 w-full" /><Bar className="h-3 w-2/3" /></div>}
      {about && (
        <section aria-label="About this song" className="mt-6 rounded-lg bg-elevated p-4">
          <h3 className="font-bold">About this song</h3>
          {about.summary && <p className="mt-2 text-sm text-muted">{about.summary}</p>}
          {(about.moods.length > 0 || about.genres.length > 0) && (
            <ul aria-label="Mood and genre" className="mt-3 flex flex-wrap gap-1.5">
              {about.moods.map((m) => <li key={`m-${m}`} className="rounded-full bg-brand/20 px-3 py-1 text-xs font-bold text-brand">{m}</li>)}
              {about.genres.map((g) => <li key={`g-${g}`} className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold">{g}</li>)}
            </ul>
          )}
          {(about.language || about.themes.length > 0) && (
            <p className="mt-3 text-xs text-muted">
              {about.language && <span>Language: <span className="text-white">{about.language}</span></span>}
              {about.language && about.themes.length > 0 && " · "}
              {about.themes.length > 0 && <span>Themes: <span className="text-white">{about.themes.join(", ")}</span></span>}
            </p>
          )}
        </section>
      )}

      {loading && <div className="mt-6 space-y-3 rounded-lg bg-elevated p-4"><Bar className="h-4 w-32" /><Bar className="aspect-[4/3] w-full" /><Bar className="h-3 w-2/3" /></div>}
      {info && (info.bio || info.image) && (
        <section className="mt-6 overflow-hidden rounded-lg bg-elevated">
          <h3 className="p-4 pb-3 font-bold">About the artist</h3>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {info.image && <img src={info.image} alt="" className="aspect-[4/3] w-full object-cover" />}
          <div className="p-4">
            <Link href={`/artist/${info.id}`} className="font-bold hover:underline">{info.name}</Link>
            {info.bio && <p className="mt-2 line-clamp-5 text-sm text-muted">{info.bio}</p>}
          </div>
        </section>
      )}

      <section className="mt-4 rounded-lg bg-elevated p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-bold">Next in queue</h3>
          <button onClick={() => useRightPanel.getState().toggle("queue")} className="text-sm font-bold text-muted hover:text-white hover:underline">Open queue</button>
        </div>
        {next ? (
          <button onClick={() => jump(index + 1)} className="flex w-full cursor-pointer items-center gap-3 rounded text-left hover:bg-hover">
            <Cover src={next.cover} className="size-12 shrink-0" />
            <span className="min-w-0"><span className="block truncate text-sm">{next.title}</span><span className="block truncate text-xs text-muted">{next.artist}</span></span>
          </button>
        ) : (
          <p className="text-sm text-muted">Nothing is queued after this song.</p>
        )}
      </section>
    </>
  );
}
