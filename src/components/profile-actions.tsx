"use client";

import { useCallback, useRef, useState } from "react";
import { DotsThree, PencilSimple } from "@phosphor-icons/react/dist/ssr";
import EditProfileModal from "@/components/edit-profile-modal";
import { useDismiss } from "@/hooks/use-dismiss";

/** Nút "…" ở trang profile của chính mình: bấm ra popover → Edit profile (modal sửa tên + avatar). */
export default function ProfileActions({ name, avatar }: { name: string; avatar: string | null }) {
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setMenu(false), []);
  useDismiss(box, menu, closeMenu);
  return (
    <>
      <div ref={box} className="relative">
        <button aria-label="More options" aria-expanded={menu} onClick={() => setMenu(!menu)} className="text-muted hover:text-white"><DotsThree weight="bold" size={32} /></button>
        {menu && (
          <div role="menu" className="absolute top-full left-0 z-30 mt-2 w-48 rounded-md bg-[#282828] p-1 shadow-2xl shadow-black/60">
            <button role="menuitem" onClick={() => { setMenu(false); setModal(true); }} className="flex w-full items-center gap-3 rounded-sm px-3 py-2.5 text-left text-sm hover:bg-white/10"><PencilSimple size={18} />Edit profile</button>
          </div>
        )}
      </div>
      {modal && <EditProfileModal name={name} avatar={avatar} onClose={() => setModal(false)} />}
    </>
  );
}
