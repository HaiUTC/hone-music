"use client";

import { useRef, useState } from "react";
import { Globe, Lock, PencilSimple, X } from "@phosphor-icons/react/dist/ssr";
import { updatePlaylist } from "@/app/(app)/playlist/actions";
import Cover from "@/components/cover";
import { useDismiss } from "@/hooks/use-dismiss";
import { uploadImage } from "@/infra/upload-image";

type Props = { id: string; name: string; description: string | null; isPublic: boolean; cover: string | null; onClose: () => void };

/** Modal "Edit details": tên, mô tả, public/private (ảnh bìa: chờ R2). */
export default function EditPlaylistModal({ id, name, description, isPublic, cover, onClose }: Props) {
  const [form, setForm] = useState({ name, description: description ?? "", isPublic });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  // coverKey: undefined = giữ ảnh cũ, null = gỡ ảnh, chuỗi = ảnh mới đã upload (chỉ áp dụng khi bấm Save)
  const [photo, setPhoto] = useState<{ key?: string | null; preview: string | null }>({ preview: cover });
  const card = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useDismiss(card, true, onClose);

  const choose = async (f?: File) => {
    if (!f) return;
    setError("");
    setUploading(true);
    try {
      const { key, preview } = await uploadImage(f, { playlistId: id }, photo.key);
      setPhoto({ key, preview });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't upload the image");
    } finally {
      setUploading(false);
      if (file.current) file.current.value = "";
    }
  };

  const save = async () => {
    setSaving(true);
    const res = await updatePlaylist(id, { ...form, coverKey: photo.key });
    setSaving(false);
    if (res.error) setError(res.error); else onClose();
  };
  const field = "w-full rounded bg-white/10 px-3 py-3 text-sm outline-none placeholder:text-muted focus:ring-1 focus:ring-white/40";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div ref={card} role="dialog" aria-label="Edit details" className="w-full max-w-[524px] rounded-lg bg-[#282828] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold">Edit details</h2>
          <button aria-label="Close" onClick={onClose} className="text-muted hover:text-white"><X size={24} /></button>
        </div>

        <div className="grid grid-cols-[180px_1fr] gap-4">
          <div>
            <button type="button" aria-label="Choose photo" disabled={uploading} onClick={() => file.current?.click()} className="group relative block w-full">
              <Cover src={photo.preview} className="size-[180px] w-full shadow-lg shadow-black/40" />
              <span className={`absolute inset-0 flex flex-col items-center justify-center gap-2 rounded bg-black/60 text-sm font-bold ${uploading ? "" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}>
                <PencilSimple size={40} />{uploading ? "Uploading…" : "Choose photo"}
              </span>
            </button>
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => choose(e.target.files?.[0])} />
            {photo.preview && !uploading && (
              <button type="button" onClick={() => setPhoto({ key: null, preview: null })} className="mt-2 w-full text-center text-xs text-muted hover:text-white hover:underline">Remove photo</button>
            )}
          </div>
          <div className="flex flex-col gap-4">
            <input aria-label="Name" value={form.name} maxLength={100} autoFocus onChange={(e) => setForm({ ...form, name: e.target.value })} className={field} />
            <textarea aria-label="Description" value={form.description} maxLength={300} placeholder="Add an optional description"
              onChange={(e) => setForm({ ...form, description: e.target.value })} className={`${field} h-full min-h-24 resize-none`} />
          </div>
        </div>

        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <div className="mt-4 flex items-center justify-between">
          <button onClick={() => setForm({ ...form, isPublic: !form.isPublic })}
            className="flex items-center gap-2 rounded-full border border-white/40 px-4 py-2 text-sm font-bold hover:border-white">
            {form.isPublic ? <><Lock size={18} />Make private</> : <><Globe size={18} />Make public</>}
          </button>
          <button onClick={save} disabled={saving || uploading} className="rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105 disabled:opacity-60">Save</button>
        </div>
      </div>
    </div>
  );
}
