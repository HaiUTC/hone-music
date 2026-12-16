"use client";

import { useRef, useState } from "react";
import { PencilSimple, X } from "@phosphor-icons/react/dist/ssr";
import { updateProfile } from "@/app/(app)/user/actions";
import Cover from "@/components/cover";
import { useDismiss } from "@/hooks/use-dismiss";
import { uploadImage } from "@/infra/upload-image";
import { toast } from "@/stores/toast-store";
import { NAME_MAX } from "@/use-cases/profile-input";

/** Modal "Edit profile": avatar (bấm để chọn, có Remove photo) + tên hiển thị. */
export default function EditProfileModal({ name, avatar, onClose }: { name: string; avatar: string | null; onClose: () => void }) {
  const [value, setValue] = useState(name);
  // key: undefined = giữ ảnh cũ, null = gỡ ảnh, chuỗi = ảnh mới đã upload (chỉ áp dụng khi bấm Save)
  const [photo, setPhoto] = useState<{ key?: string | null; preview: string | null }>({ preview: avatar });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "upload" | "save">("");
  const card = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useDismiss(card, true, onClose);

  const choose = async (f?: File) => {
    if (!f) return;
    setError(""); setBusy("upload");
    try {
      const { key, preview } = await uploadImage(f, { avatar: true }, photo.key); // ảnh tạm trước đó (chưa lưu) bị xoá khỏi R2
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
    const res = await updateProfile({ name: value, avatarKey: photo.key });
    setBusy("");
    if (res.error) return setError(res.error);
    toast("Profile saved");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div ref={card} role="dialog" aria-label="Edit profile" className="w-full max-w-[524px] rounded-lg bg-[#282828] p-6 text-left shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold">Edit profile</h2>
          <button aria-label="Close" onClick={onClose} className="text-muted hover:text-white"><X size={24} /></button>
        </div>
        <div className="grid grid-cols-[180px_1fr] items-start gap-4">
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
          <label className="block">
            <span className="mb-1 block text-sm font-bold">Name</span>
            <input aria-label="Name" value={value} maxLength={NAME_MAX} autoFocus placeholder="Your name" onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()}
              className="w-full rounded bg-white/10 px-3 py-3 text-sm outline-none placeholder:text-muted focus:ring-1 focus:ring-white/40" />
          </label>
        </div>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <p className="mt-4 text-xs text-muted">By proceeding, you agree to give Rhythm access to the image you choose to upload.</p>
        <div className="mt-2 flex justify-end">
          <button onClick={save} disabled={busy !== ""} className="rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105 disabled:opacity-60">Save</button>
        </div>
      </div>
    </div>
  );
}
