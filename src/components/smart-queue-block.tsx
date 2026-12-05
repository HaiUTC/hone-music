"use client";

import { useRef, useState } from "react";
import { Lock, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { fetchMood } from "@/lib/queue-client";
import { useAutoplay } from "@/stores/autoplay-store";
import { useEntitlement } from "@/stores/entitlement-store";
import { usePlayer } from "@/stores/player-store";
import { toast } from "@/stores/toast-store";
import { useUpgrade } from "@/stores/upgrade-store";
import { MOOD_VOCAB, QUERY_MAX_CHARS } from "@/use-cases/ai-constants";

const NEED_PREMIUM = "Smart queue is for Premium members.";

/**
 * Khối "Smart queue" trong panel Queue: công tắc Autoplay + chip mood + ô gõ tự do ("tập gym", "học bài đêm khuya"…).
 * Bấm chip / gửi câu → THAY các bài sắp phát (bài đang phát giữ nguyên), nguồn phát = queue. Free: thấy nhưng khoá, bấm → dialog nâng cấp.
 */
export default function SmartQueueBlock() {
  const locked = useEntitlement((s) => s.isPremium) === false;
  const upgrade = useUpgrade((s) => s.show);
  const enabled = useAutoplay((s) => s.enabled);
  const setEnabled = useAutoplay((s) => s.set);
  const [busy, setBusy] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ error: boolean; text: string } | null>(null);
  const latest = useRef(0); // bấm chip khác khi chưa xong: chỉ kết quả của lần bấm mới nhất được dùng

  const run = async (key: string, body: { mood: string } | { prompt: string }) => {
    if (locked) return upgrade(NEED_PREMIUM);
    const id = ++latest.current;
    setBusy(key);
    setMsg(null);
    const r = await fetchMood({ ...body, length: 20 });
    if (id !== latest.current) return;
    setBusy(null);
    if (!r.ok) {
      if (r.reason === "premium") { useEntitlement.getState().set(false); return upgrade(NEED_PREMIUM); }
      return setMsg({ error: true, text: r.message });
    }
    // KHÔNG xoá hàng đợi hiện tại khi không tìm được gì
    if (!r.tracks.length) return setMsg({ error: true, text: "Not enough songs match that yet. Try another mood." });
    const n = usePlayer.getState().replaceNext(r.tracks, { smart: true });
    setMsg({ error: false, text: `Queued ${n} ${n === 1 ? "song" : "songs"} up next` });
    toast(`Queued ${n} ${n === 1 ? "song" : "songs"}`);
    setText("");
  };

  const submit = (e: React.FormEvent) => { e.preventDefault(); if (text.trim()) void run("prompt", { prompt: text }); };

  return (
    <section aria-label="Smart queue" className="mb-6 rounded-lg bg-white/5 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-bold">{locked ? <Lock size={14} weight="fill" className="text-brand" /> : <Sparkle size={14} weight="fill" className="text-brand" />}Smart queue</h3>
        <label className={`flex items-center gap-2 text-xs ${locked ? "text-muted" : ""}`}>
          Autoplay
          <button type="button" role="switch" aria-checked={!locked && enabled} aria-label="Autoplay" title={locked ? "Premium only" : "When your queue ends, keep playing similar songs"}
            onClick={() => (locked ? upgrade(NEED_PREMIUM) : setEnabled(!enabled))}
            className={`relative h-5 w-9 rounded-full transition-colors ${!locked && enabled ? "bg-brand" : "bg-white/25"} ${locked ? "cursor-not-allowed opacity-60" : ""}`}>
            <span className={`absolute top-0.5 left-0.5 size-4 rounded-full bg-white transition-transform ${!locked && enabled ? "translate-x-4" : ""}`} />
          </button>
        </label>
      </div>
      <div className={`flex flex-wrap gap-1.5 ${locked ? "opacity-60" : ""}`} role="group" aria-label="Moods">
        {MOOD_VOCAB.map((m) => (
          <button key={m} type="button" disabled={busy !== null} onClick={() => void run(m, { mood: m })} title={locked ? "Premium only" : `Queue ${m} songs`}
            className={`rounded-full bg-white/10 px-3 py-1 text-xs font-bold capitalize hover:bg-white/20 disabled:opacity-50 ${busy === m ? "animate-pulse" : ""} ${locked ? "cursor-not-allowed" : ""}`}>{m}</button>
        ))}
      </div>
      <form onSubmit={submit} className={`mt-2 flex gap-2 ${locked ? "opacity-60" : ""}`}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={QUERY_MAX_CHARS} aria-label="Describe what you want to hear" placeholder="Gym, late-night study…" disabled={busy !== null}
          onFocus={() => { if (locked) upgrade(NEED_PREMIUM); }}
          className="min-w-0 flex-1 rounded bg-white/10 px-3 py-1.5 text-sm outline-none placeholder:text-muted focus:ring-1 focus:ring-white/40" />
        <button type="submit" disabled={busy !== null || !text.trim()} className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-black hover:scale-105 disabled:opacity-50">{busy === "prompt" ? "…" : "Queue it"}</button>
      </form>
      <p role={msg?.error ? "alert" : "status"} className={`mt-2 min-h-4 text-xs ${msg?.error ? "text-red-400" : "text-muted"}`}>{msg?.text ?? "Replaces what’s up next."}</p>
    </section>
  );
}
