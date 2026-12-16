"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkle, X } from "@phosphor-icons/react/dist/ssr";
import { createAiPlaylist } from "@/app/(app)/playlist/ai-actions";
import { useDismiss } from "@/hooks/use-dismiss";
import { toast } from "@/stores/toast-store";
import { QUERY_MAX_CHARS } from "@/use-cases/ai-constants";
import { EXAMPLE_PROMPTS, LENGTH_CHOICES } from "@/use-cases/recommend/ai-playlist-input";

/** Hộp thoại "AI playlist": gõ mô tả (hoặc chọn câu mẫu) → tạo playlist private từ các bài trong app rồi mở nó. */
export default function AiPlaylistModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [length, setLength] = useState<number>(20);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  useDismiss(card, !creating, onClose); // đang tạo thì không đóng được (tránh tạo xong mà không mở)

  const create = async () => {
    setError("");
    setCreating(true);
    const res = await createAiPlaylist({ prompt, length });
    setCreating(false);
    if (res.error || !res.id) return setError(res.error ?? "Couldn't create the playlist");
    toast("Playlist created");
    onClose();
    router.push(`/playlist/${res.id}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div ref={card} role="dialog" aria-label="AI playlist" className="w-full max-w-[524px] rounded-lg bg-[#282828] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-2xl font-bold"><Sparkle size={24} weight="fill" className="text-brand" />AI playlist</h2>
          <button aria-label="Close" disabled={creating} onClick={onClose} className="text-muted hover:text-white disabled:opacity-50"><X size={24} /></button>
        </div>
        <p className="mb-3 text-sm text-muted">Describe the mood, moment or story. We&apos;ll build a playlist from the songs on Rhythm.</p>
        <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={QUERY_MAX_CHARS} rows={3} disabled={creating} placeholder="e.g. Rainy night drive with the windows down"
          className="w-full resize-none rounded bg-white/10 px-3 py-3 text-sm outline-none placeholder:text-muted focus:ring-1 focus:ring-white/40" />
        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLE_PROMPTS.map((p) => (
            <button key={p} type="button" disabled={creating} onClick={() => setPrompt(p)} className="rounded-full bg-white/10 px-3 py-1 text-sm hover:bg-white/20 disabled:opacity-50">{p}</button>
          ))}
        </div>
        <div className="mt-5 flex items-center justify-between gap-4">
          <label className="flex items-center gap-2 text-sm text-muted">
            Songs
            <select value={length} onChange={(e) => setLength(Number(e.target.value))} disabled={creating} className="rounded bg-white/10 px-2 py-1 text-white outline-none">
              {LENGTH_CHOICES.map((n) => <option key={n} value={n} className="bg-[#282828]">{n}</option>)}
            </select>
          </label>
          <button onClick={create} disabled={creating || prompt.trim().length < 3} className="rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105 disabled:opacity-50 disabled:hover:scale-100">
            {creating ? "Creating…" : "Create playlist"}
          </button>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
      </div>
    </div>
  );
}
