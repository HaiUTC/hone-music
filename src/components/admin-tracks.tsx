"use client";

import { useState, useTransition } from "react";
import { Pause, Play } from "@phosphor-icons/react/dist/ssr";
import { deleteTrack } from "@/app/(app)/admin/tracks/actions";
import TrackModal, { type TrackForm } from "@/components/admin-track-modal";
import Cover from "@/components/cover";
import { isSyncedLyrics } from "@/use-cases/lyrics";
import { usePlayer } from "@/stores/player-store";
import { toast } from "@/stores/toast-store";

const fmtSeconds = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
type Row = TrackForm & { artistName: string; src: string };
type Artist = { id: string; name: string; image: string | null };

/** Bài của dòng này ở dạng player: phát cả danh sách đang hiển thị (đã lọc) bắt đầu từ bài bấm. */
const toPlayerTrack = (t: Row) => ({ id: t.id, title: t.title, artist: t.artistName, artistHref: `/artist/${t.artistId}`, cover: t.cover, src: t.src });

function TrackRow({ track, artists, queue }: { track: Row; artists: Artist[]; queue: Row[] }) {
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
  const [adding, setAdding] = useState(false);
  const shown = artist ? tracks.filter((t) => t.artistId === artist) : tracks;
  return (
    <>
      <div className="mb-3 flex max-w-5xl items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <select aria-label="Filter by artist" value={artist} onChange={(e) => setArtist(e.target.value)} className="rounded bg-elevated px-2 py-1.5 text-sm">
            <option value="">All artists</option>
            {artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <p className="text-sm text-muted">{shown.length} songs</p>
        </div>
        <button onClick={() => setAdding(true)} disabled={!artists.length} title={artists.length ? undefined : "Create an artist first"} className="rounded-full bg-white px-5 py-2 text-sm font-bold text-black hover:scale-105 disabled:opacity-50">New song</button>
      </div>
      <table className="w-full max-w-5xl text-left text-sm">
        <thead className="border-b border-white/10 text-muted">
          <tr><th className="py-2 font-normal">Title</th><th className="font-normal">Artist</th><th className="font-normal">Length</th><th className="font-normal">Lyrics</th><th /></tr>
        </thead>
        <tbody>{shown.map((t) => <TrackRow key={t.id} track={t} artists={artists} queue={shown} />)}</tbody>
      </table>
      {adding && <TrackModal artists={artists} defaultArtist={artist} onClose={() => setAdding(false)} />}
    </>
  );
}
