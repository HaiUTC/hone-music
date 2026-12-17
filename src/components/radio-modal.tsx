"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Broadcast, X } from "@phosphor-icons/react/dist/ssr";
import { getRadioChoices, removeRadio, saveRadio, type RadioChoice } from "@/app/(admin)/admin/playlists/actions";
import { RadioCover } from "@/components/radio-art";
import { useDismiss } from "@/hooks/use-dismiss";
import { toast } from "@/stores/toast-store";
import { ARTIST_REGIONS } from "@/use-cases/artist-input";
import { radioName, RADIO_COLORS, type RadioColor } from "@/use-cases/radios";

/** Hộp thoại "Radio" (admin): chọn nghệ sĩ gốc + màu bìa → bật radio rồi mở nó. Bài được trộn tự động theo mood. */
export default function RadioModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [artists, setArtists] = useState<RadioChoice[] | null>(null);
  const [id, setId] = useState("");
  const [color, setColor] = useState<RadioColor | null>(null);
  const [error, setError] = useState("");
  const [saving, start] = useTransition();
  const card = useRef<HTMLDivElement>(null);
  useDismiss(card, !saving, onClose);
  const load = useCallback(() => getRadioChoices().then((r) => (r.error ? setError(r.error) : setArtists(r.artists ?? []))), []);
  useEffect(() => { void load(); }, [load]);

  const artist = artists?.find((a) => a.id === id);
  const chosen: RadioColor = color ?? artist?.color ?? "orange";
  const created = artists?.filter((a) => a.color) ?? [];

  const save = () => start(async () => {
    setError("");
    const res = await saveRadio(id, chosen);
    if (res.error) return setError(res.error);
    toast(`${artist?.color ? "Updated" : "Created"} ${radioName(artist!.name)}`);
    onClose();
    router.push(`/radio/${id}`);
  });
  const remove = (a: RadioChoice) => start(async () => {
    const res = await removeRadio(a.id);
    if (res.error) return setError(res.error);
    toast(`Removed ${radioName(a.name)}`);
    await load();
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div ref={card} role="dialog" aria-label="Radio" className="max-h-full w-full max-w-[524px] overflow-y-auto rounded-lg bg-[#282828] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-2xl font-bold"><Broadcast size={24} weight="bold" className="text-brand" />Radio</h2>
          <button aria-label="Close" disabled={saving} onClick={onClose} className="text-muted hover:text-white disabled:opacity-50"><X size={24} /></button>
        </div>
        <p className="mb-3 text-sm text-muted">Pick an artist. The radio mixes their songs with songs of a similar mood by other artists from the same group (Vietnam or Global).</p>
        <select aria-label="Artist" value={id} disabled={saving || !artists} onChange={(e) => { setId(e.target.value); setColor(null); }} className="w-full rounded bg-white/10 px-3 py-3 text-sm outline-none">
          <option value="" disabled className="bg-[#282828]">{artists ? "Choose an artist" : "Loading…"}</option>
          {artists?.map((a) => <option key={a.id} value={a.id} className="bg-[#282828]">{a.name} · {ARTIST_REGIONS[a.region]}{a.color ? " · Created" : ""}</option>)}
        </select>
        {artist && <RadioCover radio={{ name: artist.name, color: chosen, image: artist.image, sides: [] }} className="mx-auto mt-4 w-52" />}
        <div className="mt-5 flex items-center justify-between gap-4">
          <label className="flex items-center gap-2 text-sm text-muted">
            Color
            <select value={chosen} onChange={(e) => setColor(e.target.value as RadioColor)} disabled={saving} className="rounded bg-white/10 px-2 py-1 text-white outline-none">
              {Object.entries(RADIO_COLORS).map(([key, c]) => <option key={key} value={key} className="bg-[#282828]">{c.label}</option>)}
            </select>
          </label>
          <button onClick={save} disabled={saving || !artist} className="rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105 disabled:opacity-50 disabled:hover:scale-100">
            {saving ? "Saving…" : artist?.color ? "Save and open" : "Create radio"}
          </button>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
        {created.length > 0 && (
          <ul className="mt-5 border-t border-white/10 pt-3 text-sm">
            {created.map((a) => (
              <li key={a.id} className="flex items-center justify-between py-1">
                <span>{radioName(a.name)}</span>
                <button disabled={saving} onClick={() => remove(a)} className="text-muted hover:text-white">Remove</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
