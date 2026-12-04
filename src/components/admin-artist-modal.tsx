"use client";

import { useRef, useState } from "react";
import { PencilSimple, X } from "@phosphor-icons/react/dist/ssr";
import { createArtist, updateArtist } from "@/app/(app)/admin/artists/actions";
import Cover from "@/components/cover";
import { useDismiss } from "@/hooks/use-dismiss";
import { toast } from "@/stores/toast-store";
import { uploadImage } from "@/infra/upload-image";

export type ArtistForm = { id: string; name: string; bio: string | null; image: string | null };

/** Modal tạo / sửa nghệ sĩ (có `artist` = sửa). Id của nghệ sĩ mới sinh sẵn ở client để ảnh upload vào đúng thư mục. */
export default function ArtistModal({ artist, onClose }: { artist?: ArtistForm; onClose: () => void }) {
  const [id] = useState(() => artist?.id ?? crypto.randomUUID());
  const [form, setForm] = useState({ name: artist?.name ?? "", bio: artist?.bio ?? "" });
  // key: undefined = giữ ảnh cũ, null = gỡ ảnh, chuỗi = ảnh mới đã upload (chỉ áp dụng khi bấm Save)
  const [photo, setPhoto] = useState<{ key?: string | null; preview: string | null }>({ preview: artist?.image ?? null });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "upload" | "save">("");
  const card = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useDismiss(card, true, onClose);

  const choose = async (f?: File) => {
    if (!f) return;
    setError(""); setBusy("upload");
    try {
      const { key, preview } = await uploadImage(f, { artistId: id }, photo.key);
      setPhoto({ key, preview });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't upload the image");
    } finally {
      setBusy("");
      if (file.current) file.current.value = "";
    }
  };

  const save = async () => {
    setBusy("save");
    const input = { ...form, imageKey: photo.key };
    const res = await (artist ? updateArtist(id, input) : createArtist(id, input));
    setBusy("");
    if (res.error) return setError(res.error);
    toast(artist ? "Artist saved" : "Artist added");
    onClose();
  };
  const field = "w-full rounded bg-white/10 px-3 py-3 text-sm outline-none placeholder:text-muted focus:ring-1 focus:ring-white/40";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div ref={card} role="dialog" aria-label={artist ? "Edit artist" : "New artist"} className="w-full max-w-[524px] rounded-lg bg-[#282828] p-6 text-left shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold">{artist ? "Edit artist" : "New artist"}</h2>
          <button aria-label="Close" onClick={onClose} className="text-muted hover:text-white"><X size={24} /></button>
        </div>
        <div className="grid grid-cols-[180px_1fr] gap-4">
          <div>
            <button type="button" aria-label="Choose photo" disabled={busy === "upload"} onClick={() => file.current?.click()} className="group relative block w-full">
              <Cover src={photo.preview} round person className="size-[180px] w-full shadow-lg shadow-black/40" />
              <span className={`absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-full bg-black/60 text-sm font-bold ${busy === "upload" ? "" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}>
                <PencilSimple size={40} />{busy === "upload" ? "Uploading…" : "Choose photo"}
              </span>
            </button>
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => choose(e.target.files?.[0])} />
            {photo.preview && busy !== "upload" && (
              <button type="button" onClick={() => setPhoto({ key: null, preview: null })} className="mt-2 w-full text-center text-xs text-muted hover:text-white hover:underline">Remove photo</button>
            )}
          </div>
          <div className="flex flex-col gap-4">
            <input aria-label="Name" value={form.name} maxLength={100} autoFocus placeholder="Artist name" onChange={(e) => setForm({ ...form, name: e.target.value })} className={field} />
            <textarea aria-label="Bio" value={form.bio} maxLength={1000} placeholder="Bio (optional)" onChange={(e) => setForm({ ...form, bio: e.target.value })} className={`${field} h-full min-h-28 resize-none`} />
          </div>
        </div>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <div className="mt-4 flex justify-end">
          <button onClick={save} disabled={busy !== ""} className="rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105 disabled:opacity-60">Save</button>
        </div>
      </div>
    </div>
  );
}
