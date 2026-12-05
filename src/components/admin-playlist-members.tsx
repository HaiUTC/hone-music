"use client";

import { useEffect, useRef, useState } from "react";
import { listPlaylistMembers, removePlaylistMember, resetPlaylistInvite, type PlaylistMember } from "@/app/(admin)/admin/playlists/actions";
import { useDismiss } from "@/hooks/use-dismiss";
import { toast } from "@/stores/toast-store";

/** Hộp Manage của một playlist: xem thành viên, gỡ một người, đặt lại link mời. Mỗi thao tác hỏi lại một lần và được ghi vào nhật ký. */
export default function PlaylistMembersModal({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  const [members, setMembers] = useState<PlaylistMember[] | null>(null);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<{ kind: "remove"; member: PlaylistMember } | { kind: "reset" } | null>(null);
  const [busy, setBusy] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  useDismiss(card, true, onClose);

  const apply = (r: Awaited<ReturnType<typeof listPlaylistMembers>>) => { if (r.error) setError(r.error); else { setError(""); setMembers(r.members ?? []); } };
  useEffect(() => { let alive = true; listPlaylistMembers(id).then((r) => { if (alive) apply(r); }); return () => { alive = false; }; }, [id]);

  const run = async () => {
    if (!confirm) return;
    setBusy(true);
    const r = confirm.kind === "remove" ? await removePlaylistMember(id, confirm.member.id) : await resetPlaylistInvite(id);
    setBusy(false);
    if (r.error) { setError(r.error); setConfirm(null); return; }
    toast(confirm.kind === "remove" ? `Removed ${confirm.member.name}` : "Invite link reset — the old link no longer works");
    setConfirm(null);
    apply(await listPlaylistMembers(id));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div ref={card} role="dialog" aria-modal="true" aria-label={`Manage ${name}`} className="w-full max-w-md rounded-lg bg-elevated p-6 shadow-2xl">
        <h2 className="text-xl font-bold">Manage “{name}”</h2>
        {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
        <h3 className="mt-5 mb-2 text-sm font-bold text-muted">Members</h3>
        {!members ? <p className="text-sm text-muted">Loading…</p> : (
          <ul>
            {members.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 border-b border-white/5 py-2 text-sm">
                <span className="min-w-0 truncate">{m.name}{m.isOwner && <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-xs text-muted">Owner</span>}</span>
                {confirm?.kind === "remove" && confirm.member.id === m.id ? (
                  <span className="shrink-0 space-x-3">
                    <button disabled={busy} onClick={run} className="font-bold text-red-400 disabled:opacity-50">Remove</button>
                    <button onClick={() => setConfirm(null)} className="text-muted hover:text-white">Cancel</button>
                  </span>
                ) : <button onClick={() => setConfirm({ kind: "remove", member: m })} disabled={members.length <= 1} title={members.length <= 1 ? "The only member can't be removed" : undefined} className="shrink-0 text-muted hover:text-white disabled:opacity-40">Remove</button>}
              </li>
            ))}
          </ul>
        )}
        {confirm?.kind === "remove" && confirm.member.isOwner && <p className="mt-2 text-xs text-muted">This person owns the playlist. Ownership moves to whoever joined next.</p>}

        <h3 className="mt-6 mb-2 text-sm font-bold text-muted">Invite link</h3>
        {confirm?.kind === "reset" ? (
          <p className="text-sm">Anyone with the old link will no longer be able to join. <span className="ml-2 space-x-3"><button disabled={busy} onClick={run} className="font-bold text-red-400 disabled:opacity-50">Reset link</button><button onClick={() => setConfirm(null)} className="text-muted hover:text-white">Cancel</button></span></p>
        ) : <button onClick={() => setConfirm({ kind: "reset" })} className="rounded-full border border-white/40 px-4 py-1.5 text-sm font-bold hover:border-white">Reset invite link</button>}

        <div className="mt-6 text-right"><button onClick={onClose} className="rounded-full bg-white px-6 py-2 text-sm font-bold text-black hover:scale-105">Done</button></div>
      </div>
    </div>
  );
}
