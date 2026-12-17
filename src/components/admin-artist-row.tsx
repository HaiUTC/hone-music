"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteArtist } from "@/app/(admin)/admin/artists/actions";
import ArtistModal, { type ArtistForm } from "@/components/admin-artist-modal";
import DeleteArtistModal from "@/components/admin-delete-artist-modal";
import Cover from "@/components/cover";
import { toast } from "@/stores/toast-store";
import { ARTIST_REGIONS, isArtistRegion } from "@/use-cases/artist-input";

export default function ArtistRow({ artist }: { artist: ArtistForm & { songs: number } }) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false); // artist còn bài → hộp xác nhận riêng
  const [sure, setSure] = useState(false);
  const [pending, start] = useTransition();
  const remove = () => start(async () => {
    const r = await deleteArtist(artist.id);
    toast(r.error ?? `Deleted ${artist.name}`);
    setSure(false);
  });
  return (
    <tr className={`border-b border-white/5 ${pending ? "opacity-50" : ""}`}>
      <td className="py-2.5">
        <Link href={`/artist/${artist.id}`} className="flex items-center gap-3 font-bold hover:underline">
          <Cover src={artist.image} round person className="size-10 shrink-0" />{artist.name}
        </Link>
      </td>
      <td className="text-muted">{isArtistRegion(artist.region) ? ARTIST_REGIONS[artist.region] : "—"}</td>
      <td className="text-muted">{artist.songs}</td>
      <td className="w-2/5 max-w-0 truncate pr-6 text-muted">{artist.bio}</td>
      <td className="space-x-4 text-right">
        {sure ? (
          <>
            <button onClick={remove} className="font-bold text-red-400">Delete forever</button>
            <button onClick={() => setSure(false)} className="text-muted hover:text-white">Cancel</button>
          </>
        ) : (
          <>
            <button onClick={() => setEditing(true)} className="text-muted hover:text-white">Edit</button>
            <button onClick={() => (artist.songs ? setDeleting(true) : setSure(true))} className="text-muted hover:text-white">Delete</button>
          </>
        )}
        {deleting && <DeleteArtistModal id={artist.id} name={artist.name} onClose={() => setDeleting(false)} />}
        {editing && <ArtistModal artist={artist} onClose={() => setEditing(false)} />}
      </td>
    </tr>
  );
}
