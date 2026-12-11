"use client";

import { useCallback, useRef, useState } from "react";
import { DotsThree, Globe, LinkSimple, Lock, PencilSimple, Trash, UserGear, UserPlus } from "@phosphor-icons/react/dist/ssr";
import { deletePlaylist, unsavePlaylist, updatePlaylist } from "@/app/(app)/playlist/actions";
import EditPlaylistModal from "@/components/edit-playlist-modal";
import PlaylistCollaboratorsModal from "@/components/playlist-collaborators-modal";
import InviteButton from "@/components/invite-button";
import { useDismiss } from "@/hooks/use-dismiss";
import { useToast } from "@/hooks/use-toast";
import { shareEntity } from "@/lib/share";

type Props = {
  id: string; name: string; description: string | null; isPublic: boolean; cover: string | null;
  isMember: boolean; memberCount: number; inviteCode: string | null;
  /** chủ playlist: có mục Manage collaborators (gỡ người, đặt lại link) */
  isOwner?: boolean; ownerId?: string; members?: { id: string; name: string; avatar: string | null; hone?: boolean }[];
  /** đã lưu vào Library (chỉ nghe) */
  saved?: boolean;
};

const item = "flex w-full items-center gap-3 rounded-sm px-3 py-2.5 text-left text-sm hover:bg-white/10";

/** Nút "…" của trang playlist: Edit details · Delete · Make private/public · Share, kèm modal sửa, hộp xác nhận xoá và toast. */
export default function PlaylistActions(p: Props) {
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState<"edit" | "delete" | "collab" | null>(null);
  const [setToast, toastNode] = useToast();
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setMenu(false), []);
  useDismiss(box, menu, closeMenu);

  const share = async () => {
    setMenu(false);
    await shareEntity({ type: "playlist", id: p.id, title: p.name }, setToast); // link kèm ?ref=<mình>; toast riêng của trang này
  };
  const togglePublic = async () => {
    setMenu(false);
    const res = await updatePlaylist(p.id, { name: p.name, description: p.description ?? "", isPublic: !p.isPublic });
    setToast(res.error ?? (p.isPublic ? "Playlist is now private" : "Playlist is now public"));
  };
  const unsave = async () => {
    setMenu(false);
    const res = await unsavePlaylist(p.id);
    setToast(res.error ?? "Removed from Your Library");
  };
  const remove = async () => {
    setBusy(true);
    const res = await deletePlaylist(p.id); // thành công → redirect về "/"
    if (res?.error) { setBusy(false); setModal(null); setToast(res.error); }
  };

  return (
    <>
      {p.inviteCode && <InviteButton code={p.inviteCode} className="text-muted hover:text-white"><UserPlus size={32} /></InviteButton>}
      <div ref={box} className="relative">
        <button aria-label="More options" aria-expanded={menu} onClick={() => setMenu(!menu)} className="text-muted hover:text-white"><DotsThree weight="bold" size={32} /></button>
        {menu && (
          <div role="menu" className="absolute top-full left-0 z-30 mt-2 w-60 rounded-md bg-[#282828] p-1 shadow-2xl shadow-black/60">
            {p.isMember && <button role="menuitem" className={item} onClick={() => { setMenu(false); setModal("edit"); }}><PencilSimple size={18} />Edit details</button>}
            {p.isMember && <button role="menuitem" className={item} onClick={() => { setMenu(false); setModal("delete"); }}><Trash size={18} />Delete</button>}
            {p.isOwner && p.ownerId && <button role="menuitem" className={item} onClick={() => { setMenu(false); setModal("collab"); }}><UserGear size={18} />Manage collaborators</button>}
            {p.isMember && (
              <button role="menuitem" className={item} onClick={togglePublic}>
                {p.isPublic ? <><Lock size={18} />Make private</> : <><Globe size={18} />Make public</>}
              </button>
            )}
            {!p.isMember && p.saved && <button role="menuitem" className={item} onClick={unsave}><Trash size={18} />Remove from Your Library</button>}
            <button role="menuitem" className={item} onClick={share}><LinkSimple size={18} />Share</button>
          </div>
        )}
      </div>

      {modal === "edit" && <EditPlaylistModal id={p.id} name={p.name} description={p.description} isPublic={p.isPublic} cover={p.cover} onClose={() => setModal(null)} />}

      {modal === "collab" && p.ownerId && <PlaylistCollaboratorsModal playlistId={p.id} name={p.name} ownerId={p.ownerId} members={p.members ?? []} onClose={() => setModal(null)} />}

      {modal === "delete" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div role="alertdialog" aria-label="Delete playlist" className="w-full max-w-md rounded-lg bg-[#282828] p-6 shadow-2xl">
            <h2 className="text-2xl font-bold">Delete from Your Library?</h2>
            <p className="mt-3 text-sm text-muted">
              {p.memberCount > 1
                ? `You'll leave "${p.name}". The other ${p.memberCount - 1 === 1 ? "member keeps" : "members keep"} it.`
                : `This will permanently delete "${p.name}".`}
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => setModal(null)} className="rounded-full px-6 py-3 font-bold text-muted hover:text-white hover:scale-105">Cancel</button>
              <button onClick={remove} disabled={busy} className="rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105 disabled:opacity-60">Delete</button>
            </div>
          </div>
        </div>
      )}

      {toastNode}
    </>
  );
}
