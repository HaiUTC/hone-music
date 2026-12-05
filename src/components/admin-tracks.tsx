"use client";

import { useState, useTransition } from "react";
import { Pause, Play } from "@phosphor-icons/react/dist/ssr";
import { deleteTrack, setTracksAccess } from "@/app/(app)/admin/tracks/actions";
import TrackModal, { type TrackForm } from "@/components/admin-track-modal";
import Cover from "@/components/cover";
import { isSyncedLyrics } from "@/use-cases/lyrics";
import type { TrackAccess } from "@/use-cases/track-key-access";
import { usePlayer } from "@/stores/player-store";
import { toast } from "@/stores/toast-store";

const fmtSeconds = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
type Row = TrackForm & { artistName: string; src: string };
type Artist = { id: string; name: string; image: string | null };

/** Bài của dòng này ở dạng player: phát cả danh sách đang hiển thị (đã lọc) bắt đầu từ bài bấm. */
const toPlayerTrack = (t: Row) => ({ id: t.id, title: t.title, artist: t.artistName, artistHref: `/artist/${t.artistId}`, cover: t.cover, src: t.src });

function TrackRow({ track, artists, queue, picked, onPick }: { track: Row; artists: Artist[]; queue: Row[]; picked: boolean; onPick: () => void }) {
  const { queue: current, index, playing, play, toggle } = usePlayer();
  const isCurrent = current[index]?.id === track.id;
  const playable = queue.filter((t) => t.src).map(toPlayerTrack);
  const [editing, setEditing] = useState(false);
  const [sure, setSure] = useState(false);
  const [pending, start] = useTransition();
  const remove = () => start(async () => {
    const r = await deleteTrack(track.id);
    toast(r.error ?? `Deleted ${track.title}`);
    setSure(false);
  });
  // bấm vào dòng = phát (bài đang phát thì tạm dừng / tiếp tục); Edit / Delete nằm trong ô riêng đã chặn nổi bọt
  const playRow = () => {
    if (!track.src) return;
    if (isCurrent) toggle(); else play(playable, playable.findIndex((x) => x.id === track.id));
  };
  const lyrics = !track.lyrics ? "—" : isSyncedLyrics(track.lyrics) ? "Synced" : "Plain";
  return (
    <tr onClick={playRow} className={`group/row border-b border-white/5 hover:bg-white/5 ${track.src ? "cursor-pointer" : ""} ${pending ? "opacity-50" : ""}`}>
      <td onClick={(e) => e.stopPropagation()} className="w-8 cursor-default py-2.5"><input type="checkbox" aria-label={`Select ${track.title}`} checked={picked} onChange={onPick} className="cursor-pointer" /></td>
      <td className="py-2.5">
        <span className="flex items-center gap-3">
          <span className="relative shrink-0">
            <Cover src={track.cover} className="size-12" />
            <button aria-label={isCurrent && playing ? `Pause ${track.title}` : `Play ${track.title}`} disabled={!track.src}
              onClick={(e) => { e.stopPropagation(); playRow(); }}
              className="absolute inset-0 flex items-center justify-center rounded bg-black/60 text-white opacity-0 focus-visible:opacity-100 group-hover/row:opacity-100 disabled:hidden">
              {isCurrent && playing ? <Pause weight="fill" size={20} /> : <Play weight="fill" size={20} />}
            </button>
          </span>
          <span className={isCurrent ? "text-brand" : ""}>{track.title}</span>
        </span>
      </td>
      <td className="text-muted">{track.artistName}</td>
      <td className="text-muted tabular-nums">{fmtSeconds(track.duration)}</td>
      <td><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${track.access === "premium" ? "bg-brand/20 text-brand" : "text-muted"}`}>{track.access === "premium" ? "Premium" : "Free"}</span></td>
      <td className="text-muted">{lyrics}</td>
      <td onClick={(e) => e.stopPropagation()} className="cursor-default space-x-4 text-right [&_button]:cursor-pointer">
        {sure ? (
          <>
            <button onClick={remove} className="font-bold text-red-400">Delete forever</button>
            <button onClick={() => setSure(false)} className="text-muted hover:text-white">Cancel</button>
          </>
        ) : (
          <>
            <button onClick={() => setEditing(true)} className="text-muted hover:text-white">Edit</button>
            <button onClick={() => setSure(true)} className="text-muted hover:text-white">Delete</button>
          </>
        )}
        {editing && <TrackModal track={track} artists={artists} onClose={() => setEditing(false)} />}
      </td>
    </tr>
  );
}

export default function AdminTracks({ tracks, artists }: { tracks: Row[]; artists: Artist[] }) {
  const [artist, setArtist] = useState("");
  const [accessFilter, setAccessFilter] = useState<"" | TrackAccess>("");
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const shown = tracks.filter((t) => (!artist || t.artistId === artist) && (!accessFilter || t.access === accessFilter));
  const pickedShown = shown.filter((t) => picked.has(t.id));
  const allPicked = shown.length > 0 && pickedShown.length === shown.length;
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (!n.delete(id)) n.add(id); return n; });
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(shown.map((t) => t.id)));
  const setAccess = (access: TrackAccess) => start(async () => {
    const ids = pickedShown.map((t) => t.id);
    const r = await setTracksAccess(ids, access);
    toast(r.error ? `${r.done}/${ids.length} changed — ${r.error}` : `${r.done} song${r.done === 1 ? "" : "s"} now ${access === "premium" ? "Premium-only" : "free"}`);
    setPicked(new Set());
  });
  return (
    <>
      <div className="mb-3 flex max-w-5xl items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select aria-label="Filter by artist" value={artist} onChange={(e) => setArtist(e.target.value)} className="rounded bg-elevated px-2 py-1.5 text-sm">
            <option value="">All artists</option>
            {artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select aria-label="Filter by access" value={accessFilter} onChange={(e) => setAccessFilter(e.target.value as "" | TrackAccess)} className="rounded bg-elevated px-2 py-1.5 text-sm">
            <option value="">Free + Premium</option>
            <option value="free">Free only</option>
            <option value="premium">Premium only</option>
          </select>
          <p className="text-sm text-muted">{shown.length} songs</p>
          {pickedShown.length > 0 && (
            <span className="flex items-center gap-2 text-sm">
              <span className="text-muted">{pickedShown.length} selected →</span>
              <button disabled={pending} onClick={() => setAccess("premium")} className="rounded-full border border-white/40 px-3 py-1 text-xs font-bold hover:border-white disabled:opacity-50">Make Premium</button>
              <button disabled={pending} onClick={() => setAccess("free")} className="rounded-full border border-white/40 px-3 py-1 text-xs font-bold hover:border-white disabled:opacity-50">Make free</button>
              {pending && <span className="text-xs text-muted">Moving files…</span>}
            </span>
          )}
        </div>
        <button onClick={() => setAdding(true)} disabled={!artists.length} title={artists.length ? undefined : "Create an artist first"} className="rounded-full bg-white px-5 py-2 text-sm font-bold text-black hover:scale-105 disabled:opacity-50">New song</button>
      </div>
      <table className="w-full max-w-5xl text-left text-sm">
        <thead className="border-b border-white/10 text-muted">
          <tr>
            <th className="w-8 py-2 font-normal"><input type="checkbox" aria-label="Select all" checked={allPicked} onChange={toggleAll} className="cursor-pointer" /></th>
            <th className="py-2 font-normal">Title</th><th className="font-normal">Artist</th><th className="font-normal">Length</th><th className="font-normal">Access</th><th className="font-normal">Lyrics</th><th />
          </tr>
        </thead>
        <tbody>{shown.map((t) => <TrackRow key={t.id} track={t} artists={artists} queue={shown} picked={picked.has(t.id)} onPick={() => toggle(t.id)} />)}</tbody>
      </table>
      {adding && <TrackModal artists={artists} defaultArtist={artist} onClose={() => setAdding(false)} />}
    </>
  );
}
