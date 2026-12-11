"use client";

import { useRef, useState } from "react";
import { removeCollaborator, resetInviteLink } from "@/app/(app)/playlist/actions";
import Avatar from "@/components/avatar";
import { useDismiss } from "@/hooks/use-dismiss";
import { toast } from "@/stores/toast-store";

type Member = { id: string; name: string; avatar: string | null; hone?: boolean };

/** Hộp "Manage collaborators" (chỉ CHỦ playlist): gỡ một người, đặt lại link mời. Danh sách lấy từ props nên tự cập nhật khi server revalidate. */
export default function PlaylistCollaboratorsModal({ playlistId, name, ownerId, members, onClose }: { playlistId: string; name: string; ownerId: string; members: Member[]; onClose: () => void }) {
  const [confirm, setConfirm] = useState<{ kind: "remove"; member: Member } | { kind: "reset" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const card = useRef<HTMLDivElement>(null);
  useDismiss(card, true, onClose);

  const run = async () => {
    if (!confirm) return;
    setBusy(true);
    setError("");
    if (confirm.kind === "remove") {
      const r = await removeCollaborator(playlistId, confirm.member.id);
      if (r.error) setError(r.error); else toast(`Removed ${confirm.member.name}`);
    } else {
      const r = await resetInviteLink(playlistId);
      if (r.error || !r.code) setError(r.error ?? "Couldn't reset the link");
      else {
        try { await navigator.clipboard.writeText(`${location.origin}/invite/${r.code}`); toast("New invite link copied — the old link no longer works"); }
        catch { toast("Invite link reset — the old link no longer works"); }
      }
    }
    setBusy(false);
    setConfirm(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div ref={card} role="dialog" aria-modal="true" aria-label={`Manage collaborators of ${name}`} className="w-full max-w-md rounded-lg bg-elevated p-6 shadow-2xl">
        <h2 className="text-xl font-bold">Collaborators</h2>
        <p className="mt-1 text-sm text-muted">People who can add and remove songs in “{name}”.</p>
        {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
        <ul className="mt-4">
          {members.map((m) => {
            const owner = m.id === ownerId;
            const confirming = confirm?.kind === "remove" && confirm.member.id === m.id;
            return (
              <li key={m.id} className="flex items-center gap-3 border-b border-white/5 py-2.5 text-sm">
                <Avatar src={m.avatar} name={m.name} size={32} hone={m.hone} />
                <span className="min-w-0 flex-1 truncate">{m.name}{owner && <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-xs text-muted">Owner</span>}</span>
                {owner ? null : confirming ? (
                  <span className="shrink-0 space-x-3">
                    <button disabled={busy} onClick={run} className="font-bold text-red-400 disabled:opacity-50">{busy ? "Removing…" : "Remove"}</button>
                    <button onClick={() => setConfirm(null)} className="text-muted hover:text-white">Cancel</button>
                  </span>
                ) : <button onClick={() => setConfirm({ kind: "remove", member: m })} className="shrink-0 text-muted hover:text-white">Remove</button>}
              </li>
            );
          })}
        </ul>
        <div className="mt-5 rounded-lg bg-white/5 p-4">
          <p className="text-sm font-bold">Invite link</p>
          <p className="mt-1 text-sm text-muted">Anyone with the link can join. Reset it to stop people from using an old link.</p>
          {confirm?.kind === "reset" ? (
            <div className="mt-3 flex items-center gap-4 text-sm">
              <button disabled={busy} onClick={run} className="rounded-full bg-white px-4 py-1.5 font-bold text-black disabled:opacity-50">{busy ? "Resetting…" : "Reset and copy new link"}</button>
              <button onClick={() => setConfirm(null)} className="text-muted hover:text-white">Cancel</button>
            </div>
          ) : <button onClick={() => setConfirm({ kind: "reset" })} className="mt-3 rounded-full border border-white/30 px-4 py-1.5 text-sm font-bold hover:border-white">Reset invite link</button>}
        </div>
        <div className="mt-6 flex justify-end"><button onClick={onClose} className="rounded-full bg-white px-6 py-2 font-bold text-black hover:scale-105">Done</button></div>
      </div>
    </div>
  );
}
