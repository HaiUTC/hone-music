"use client";

import { useRef, useState } from "react";
import { PencilSimple, X } from "@phosphor-icons/react/dist/ssr";
import { createArtist, updateArtist } from "@/app/(admin)/admin/artists/actions";
import Cover from "@/components/cover";
import { useDismiss } from "@/hooks/use-dismiss";
import type { ImageShape } from "@/infra/image-to-webp";
import { ARTIST_REGIONS } from "@/use-cases/artist-input";
import { toast } from "@/stores/toast-store";
import { uploadImage } from "@/infra/upload-image";

/** `image` = avatar, `cover` = banner đầu trang, `about` = ảnh nền khối About. */
export type ArtistForm = { id: string; name: string; bio: string | null; region: string | null; image: string | null; cover: string | null; about: string | null };

type Slot = "image" | "cover" | "about";
// key: undefined = giữ ảnh cũ, null = gỡ ảnh, chuỗi = ảnh mới đã upload (chỉ áp dụng khi bấm Save)
type Photo = { key?: string | null; preview: string | null };

/** Modal tạo / sửa nghệ sĩ (có `artist` = sửa). Id của nghệ sĩ mới sinh sẵn ở client để ảnh upload vào đúng thư mục. */
export default function ArtistModal({ artist, onClose }: { artist?: ArtistForm; onClose: () => void }) {
  const [id] = useState(() => artist?.id ?? crypto.randomUUID());
  const [form, setForm] = useState({ name: artist?.name ?? "", bio: artist?.bio ?? "", region: artist?.region ?? "" });
  const [photos, setPhotos] = useState<Record<Slot, Photo>>({ image: { preview: artist?.image ?? null }, cover: { preview: artist?.cover ?? null }, about: { preview: artist?.about ?? null } });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | Slot | "save">("");
  const card = useRef<HTMLDivElement>(null);
  useDismiss(card, true, onClose);

  const choose = async (slot: Slot, shape: ImageShape, f?: File) => {
    if (!f) return;
    setError(""); setBusy(slot);
    try {
      const { key, preview } = await uploadImage(f, { artistId: id }, photos[slot].key, shape); // ảnh tạm trước đó (chưa lưu) bị xoá khỏi R2
      setPhotos((p) => ({ ...p, [slot]: { key, preview } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't upload the image");
    } finally {
      setBusy("");
    }
  };

  const save = async () => {
    setBusy("save");
    const input = { ...form, imageKey: photos.image.key, coverKey: photos.cover.key, aboutKey: photos.about.key };
    const res = await (artist ? updateArtist(id, input) : createArtist(id, input));
    setBusy("");
    if (res.error) return setError(res.error);
    toast(artist ? "Artist saved" : "Artist added");
    onClose();
  };
  const field = "w-full rounded bg-white/10 px-3 py-3 text-sm outline-none placeholder:text-muted focus:ring-1 focus:ring-white/40";
  const slot = (s: Slot) => ({ photo: photos[s], uploading: busy === s, onFile: (f?: File) => choose(s, s === "image" ? "square" : "wide", f), onRemove: () => setPhotos((p) => ({ ...p, [s]: { key: null, preview: null } })) });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div ref={card} role="dialog" aria-label={artist ? "Edit artist" : "New artist"} className="max-h-full w-full max-w-[560px] overflow-y-auto rounded-lg bg-[#282828] p-6 text-left shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold">{artist ? "Edit artist" : "New artist"}</h2>
          <button aria-label="Close" onClick={onClose} className="text-muted hover:text-white"><X size={24} /></button>
        </div>
        <div className="grid grid-cols-[180px_1fr] gap-4">
          <AvatarSlot {...slot("image")} />
          <div className="flex flex-col gap-4">
            <input aria-label="Name" value={form.name} maxLength={100} autoFocus placeholder="Artist name" onChange={(e) => setForm({ ...form, name: e.target.value })} className={field} />
            <select aria-label="Nationality" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} className={`${field} ${form.region ? "" : "text-muted"}`}>
              <option value="" disabled className="bg-[#282828]">Nationality</option>
              {Object.entries(ARTIST_REGIONS).map(([value, label]) => <option key={value} value={value} className="bg-[#282828] text-white">{label}</option>)}
            </select>
            <textarea aria-label="Bio" value={form.bio} maxLength={1000} placeholder="Bio (optional)" onChange={(e) => setForm({ ...form, bio: e.target.value })} className={`${field} h-full min-h-28 resize-none`} />
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4">
          <WideSlot label="Cover" hint="Top of the artist page" {...slot("cover")} />
          <WideSlot label="About image" hint="Behind the About text" {...slot("about")} />
        </div>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <div className="mt-4 flex justify-end">
          <button onClick={save} disabled={busy !== ""} className="rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105 disabled:opacity-60">Save</button>
        </div>
      </div>
    </div>
  );
}

type SlotProps = { photo: Photo; uploading: boolean; onFile: (f?: File) => void; onRemove: () => void };

/** Avatar tròn (vuông 1:1). */
function AvatarSlot({ photo, uploading, onFile, onRemove }: SlotProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <button type="button" aria-label="Choose photo" disabled={uploading} onClick={() => input.current?.click()} className="group relative block w-full">
        <Cover src={photo.preview} round person className="size-[180px] w-full shadow-lg shadow-black/40" />
        <span className={`absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-full bg-black/60 text-sm font-bold ${uploading ? "" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}>
          <PencilSimple size={40} />{uploading ? "Uploading…" : "Choose photo"}
        </span>
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      {photo.preview && !uploading && <button type="button" onClick={onRemove} className="mt-2 w-full text-center text-xs text-muted hover:text-white hover:underline">Remove photo</button>}
    </div>
  );
}

/** Ảnh rộng 16:9 (cover / about). */
function WideSlot({ label, hint, photo, uploading, onFile, onRemove }: SlotProps & { label: string; hint: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <p className="mb-1 text-sm font-bold">{label}</p>
      <button type="button" aria-label={`Choose ${label.toLowerCase()}`} disabled={uploading} onClick={() => input.current?.click()} className="group relative block aspect-video w-full overflow-hidden rounded bg-hover">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo.preview && <img src={photo.preview} alt="" className="size-full object-cover" />}
        <span className={`absolute inset-0 flex items-center justify-center gap-2 bg-black/60 text-sm font-bold ${uploading || !photo.preview ? "" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}>
          <PencilSimple size={24} />{uploading ? "Uploading…" : photo.preview ? "Change" : "Choose image"}
        </span>
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="mt-1 flex items-center justify-between text-xs text-muted">
        <span>{hint}</span>
        {photo.preview && !uploading && <button type="button" onClick={onRemove} className="hover:text-white hover:underline">Remove</button>}
      </div>
    </div>
  );
}
