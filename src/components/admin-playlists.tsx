"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setFeatured } from "@/app/(admin)/admin/playlists/actions";
import PlaylistMembersModal from "@/components/admin-playlist-members";
import Cover from "@/components/cover";
import { toast } from "@/stores/toast-store";

type Row = { id: string; name: string; cover: string | null; isPublic: boolean; isFeatured: boolean; owner: string; songs: number };

function PlaylistRow({ p }: { p: Row }) {
  const [pending, start] = useTransition();
  const [managing, setManaging] = useState(false);
  const locked = !p.isPublic && !p.isFeatured; // private → không featured được
  const toggle = () => start(async () => {
    const r = await setFeatured(p.id, !p.isFeatured);
    toast(r.error ?? (p.isFeatured ? `Removed ${p.name} from featured` : `Featured ${p.name}`));
  });
  return (
    <tr className={`border-b border-white/5 ${pending ? "opacity-50" : ""}`}>
      <td className="py-2.5">
        <Link href={`/playlist/${p.id}`} className="flex items-center gap-3 hover:underline"><Cover src={p.cover} className="size-12 shrink-0" />{p.name}</Link>
      </td>
      <td className="text-muted">{p.owner}</td>
      <td className="text-muted">{p.songs}</td>
      <td className="text-muted">{p.isPublic ? "Public" : "Private"}</td>
      <td className="text-right">
        <button onClick={() => setManaging(true)} className="mr-5 text-muted hover:text-white">Manage</button>
        {managing && <PlaylistMembersModal id={p.id} name={p.name} onClose={() => setManaging(false)} />}
        <button role="switch" aria-checked={p.isFeatured} aria-label={`Featured: ${p.name}`} disabled={locked || pending} onClick={toggle}
          title={locked ? "Only public playlists can be featured" : undefined}
          className={`relative h-6 w-11 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${p.isFeatured ? "bg-brand" : "bg-white/20"}`}>
          <span className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${p.isFeatured ? "left-[22px]" : "left-0.5"}`} />
        </button>
      </td>
    </tr>
  );
}

export default function AdminPlaylists({ playlists }: { playlists: Row[] }) {
  const featured = playlists.filter((p) => p.isFeatured).length;
  return (
    <>
      <p className="mb-3 text-sm text-muted">{playlists.length} playlists · {featured} featured on Home. Only public playlists can be featured.</p>
      <table className="w-full max-w-4xl text-left text-sm">
        <thead className="border-b border-white/10 text-muted">
          <tr><th className="py-2 font-normal">Playlist</th><th className="font-normal">Owner</th><th className="font-normal">Songs</th><th className="font-normal">Visibility</th><th className="text-right font-normal">Manage · Featured</th></tr>
        </thead>
        <tbody>{playlists.map((p) => <PlaylistRow key={p.id} p={p} />)}</tbody>
      </table>
    </>
  );
}
