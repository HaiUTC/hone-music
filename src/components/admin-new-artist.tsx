"use client";

import { useState } from "react";
import ArtistModal from "@/components/admin-artist-modal";

export default function NewArtistButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="rounded-full bg-white px-5 py-2 text-sm font-bold text-black hover:scale-105">New artist</button>
      {open && <ArtistModal onClose={() => setOpen(false)} />}
    </>
  );
}
