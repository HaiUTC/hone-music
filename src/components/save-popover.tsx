"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle, Circle, Heart, MagnifyingGlass, Plus } from "@phosphor-icons/react/dist/ssr";
import { createPlaylistFromTrack, saveTrack } from "@/app/(app)/liked/save-actions";
import Cover from "@/components/cover";
import type { TrackSaves } from "@/use-cases/get-track-saves";

const W = 352;
const MARGIN = 8;
const LIKED = "liked";

type Entry = { key: string; name: string; subtitle: string; cover: string | null; has: boolean };

/** Đặt popover cạnh nút tim, luôn nằm trong màn hình: mở xuống nếu đủ chỗ, không thì mở lên (vd. tim ở thanh player). */
function place(r: DOMRect) {
  const w = Math.min(W, window.innerWidth - MARGIN * 2); // iPhone nhỏ hẹp hơn 352px + lề
  const left = Math.min(Math.max(MARGIN, r.right - w), window.innerWidth - w - MARGIN);
  const below = window.innerHeight - r.bottom - MARGIN * 2;
  const above = r.top - MARGIN * 2;
  return below >= 420 || below >= above
    ? { left, top: r.bottom + MARGIN, maxHeight: Math.min(540, below) }
    : { left, bottom: window.innerHeight - r.top + MARGIN, maxHeight: Math.min(540, above) };
}

type Props = {
  trackId: string;
  anchor: HTMLElement;
  /** Done / New playlist xong: `message` để hiện toast; `liked` = trạng thái thích mới (nếu có đổi). */
  onClose: (result?: { message: string; liked?: boolean }) => void;
};

export default function SavePopover({ trackId, anchor, onClose }: Props) {
  const pos = useMemo(() => place(anchor.getBoundingClientRect()), [anchor]);
  const pop = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<TrackSaves | null>(null);
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let stale = false;
    fetch(`/api/track-saves?trackId=${trackId}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d: TrackSaves) => {
      if (stale) return;
      setData(d);
      setSel({ [LIKED]: d.liked, ...Object.fromEntries(d.playlists.map((p) => [p.id, p.hasTrack])) });
    }).catch(() => { if (!stale) setError("Couldn't load your playlists"); });
    return () => { stale = true; };
  }, [trackId]);

  // đóng khi bấm ra ngoài (trừ nút tim — nó tự xử lý), Esc, cuộn trang, đổi cỡ cửa sổ
  useEffect(() => {
    const out = (e: MouseEvent) => { const t = e.target as Node; if (!pop.current?.contains(t) && !anchor.contains(t)) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const scroll = (e: Event) => { if (!pop.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener("mousedown", out);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", scroll, true);
    const resize = () => onClose();
    window.addEventListener("resize", resize);
    return () => { document.removeEventListener("mousedown", out); document.removeEventListener("keydown", esc); window.removeEventListener("scroll", scroll, true); window.removeEventListener("resize", resize); };
  }, [anchor, onClose]);

  const entries: Entry[] = data ? [
    { key: LIKED, name: "Liked Songs", subtitle: `${data.likedCount} ${data.likedCount === 1 ? "song" : "songs"}`, cover: null, has: data.liked },
    ...data.playlists.map((p) => ({ key: p.id, name: p.name, subtitle: `${p.count} ${p.count === 1 ? "song" : "songs"}`, cover: p.cover, has: p.hasTrack })),
  ] : [];
  const needle = q.trim().toLowerCase();
  const shown = entries.filter((e) => !needle || e.name.toLowerCase().includes(needle));
  const saved = shown.filter((e) => e.has), others = shown.filter((e) => !e.has);

  const done = async () => {
    if (!data) return;
    const add = data.playlists.filter((p) => sel[p.id] && !p.hasTrack), remove = data.playlists.filter((p) => !sel[p.id] && p.hasTrack);
    const likedChanged = sel[LIKED] !== data.liked;
    if (!add.length && !remove.length && !likedChanged) return onClose();
    setBusy(true);
    const res = await saveTrack(trackId, { liked: likedChanged ? sel[LIKED] : undefined, add: add.map((p) => p.id), remove: remove.map((p) => p.id) });
    setBusy(false);
    if (res.error) return setError(res.error);
    const names = (xs: string[]) => (xs.length === 1 ? xs[0] : `${xs.length} playlists`);
    const added = [...(likedChanged && sel[LIKED] ? ["Liked Songs"] : []), ...add.map((p) => p.name)];
    const removed = [...(likedChanged && !sel[LIKED] ? ["Liked Songs"] : []), ...remove.map((p) => p.name)];
    onClose({
      message: [added.length && `Added to ${names(added)}`, removed.length && `Removed from ${names(removed)}`].filter(Boolean).join(" · "),
      liked: likedChanged ? sel[LIKED] : undefined,
    });
  };

  const create = async () => {
    setBusy(true);
    const res = await createPlaylistFromTrack(trackId);
    setBusy(false);
    if ("error" in res) return setError(res.error);
    onClose({ message: `Added to ${res.name}` });
  };

  const row = (e: Entry) => (
    <li key={e.key}>
      <button role="checkbox" aria-checked={!!sel[e.key]} onClick={() => setSel((s) => ({ ...s, [e.key]: !s[e.key] }))}
        className="flex w-full items-center gap-3 rounded p-2 text-left hover:bg-white/10">
        {e.key === LIKED
          ? <span className="flex size-12 shrink-0 items-center justify-center rounded bg-gradient-to-br from-[#450af5] to-[#c4efd9]"><Heart weight="fill" size={20} /></span>
          : <Cover src={e.cover} className="size-12 shrink-0" />}
        <span className="min-w-0 flex-1"><p className="truncate">{e.name}</p><p className="truncate text-sm text-muted">{e.subtitle}</p></span>
        {sel[e.key] ? <CheckCircle weight="fill" size={24} className="shrink-0 text-brand" /> : <Circle size={24} className="shrink-0 text-muted" />}
      </button>
    </li>
  );

  return createPortal(
    <div ref={pop} role="dialog" aria-label="Add to playlist" style={{ ...pos, width: Math.min(W, window.innerWidth - MARGIN * 2) }} className="fixed z-50 flex flex-col rounded-lg bg-[#282828] shadow-2xl shadow-black/70">
      <div className="px-4 pt-4">
        <h2 className="mb-3 text-sm font-bold text-muted">Add to playlist</h2>
        <label className="flex items-center gap-3 rounded bg-white/10 px-3 py-2 focus-within:ring-1 focus-within:ring-white/40">
          <MagnifyingGlass size={18} className="text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a playlist" aria-label="Find a playlist" className="w-full bg-transparent text-sm outline-none placeholder:text-muted" />
        </label>
        <button onClick={create} disabled={busy || !data} className="mt-2 flex w-full items-center gap-4 rounded p-2 text-left hover:bg-white/10 disabled:opacity-60"><Plus size={22} />New playlist</button>
        <div className="mt-1 border-t border-white/10" />
      </div>

      <div className="min-h-24 flex-1 overflow-y-auto px-2 pb-2">
        {!data && !error && [0, 1, 2].map((i) => <div key={i} className="flex items-center gap-3 p-2"><span className="size-12 animate-pulse rounded bg-white/10" /><span className="h-3 w-28 animate-pulse rounded bg-white/10" /></div>)}
        {data && !shown.length && <p className="px-2 py-6 text-sm text-muted">No playlists found</p>}
        {saved.length > 0 && <><h3 className="px-2 pt-3 pb-1 text-sm font-bold text-muted">Saved in</h3><ul>{saved.map(row)}</ul></>}
        {others.length > 0 && <><h3 className="px-2 pt-3 pb-1 text-sm font-bold text-muted">Recently updated</h3><ul>{others.map(row)}</ul></>}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-white/10 px-4 py-3">
        {error && <p className="mr-auto text-xs text-red-400">{error}</p>}
        <button onClick={() => onClose()} className="rounded-full px-4 py-2 text-sm font-bold text-muted hover:scale-105 hover:text-white">Cancel</button>
        <button onClick={done} disabled={busy || !data} className="rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black hover:scale-105 disabled:opacity-60">Done</button>
      </div>
    </div>,
    document.body,
  );
}
