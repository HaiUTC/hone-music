"use client";

import { useState } from "react";
import { PencilSimple, Plus } from "@phosphor-icons/react/dist/ssr";
import EditPlaylistModal from "@/components/edit-playlist-modal";
import { useAddPanel } from "@/stores/add-panel-store";

type Props = { id: string; name: string; description: string | null; isPublic: boolean; cover: string | null };

/** Hàng nút dưới nút play: Add (mở panel thêm bài) + Name & details (mở modal Edit details) — mọi thành viên. */
export default function PlaylistToolbar(p: Props) {
  const openPanel = useAddPanel((s) => s.open);
  const [modal, setModal] = useState(false);
  return (
    <div className="mb-4 flex gap-2">
      <button onClick={() => openPanel(p.id)} className="flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-bold text-black hover:scale-105"><Plus size={18} weight="bold" />Add</button>
      <button onClick={() => setModal(true)} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2.5 text-sm font-bold hover:bg-white/20"><PencilSimple size={18} />Name &amp; details</button>
      {modal && <EditPlaylistModal id={p.id} name={p.name} description={p.description} isPublic={p.isPublic} cover={p.cover} onClose={() => setModal(false)} />}
    </div>
  );
}
