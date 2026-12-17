"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, MusicNotesPlus, SpinnerGap, Warning, X } from "@phosphor-icons/react/dist/ssr";
import { dismissMusicJob, generateMusic, refreshMusicJob, type GenerateResult } from "@/app/(app)/ai-music/actions";
import { useEntitlement } from "@/stores/entitlement-store";
import { toast } from "@/stores/toast-store";
import { useUpgrade } from "@/stores/upgrade-store";
import { LYRICS_MAX, PROMPT_MAX, STYLE_MAX, TITLE_MAX, type VocalGender } from "@/use-cases/ai-music/input";
import type { CoverChoice, UiJob } from "@/use-cases/list-ai-music";

const EXAMPLES = ["An upbeat acoustic song about a summer road trip", "Soft lo-fi beat for late-night studying", "A dreamy synthwave track about a city at night", "Emotional piano ballad about missing home"];
const STAGE: Record<string, string> = { starting: "Starting…", waiting: "Waiting in line…", queuing: "Waiting in line…", saving: "Saving your song…" };
const POLL_MS = 5000;
const field = "w-full rounded bg-white/10 px-3 py-2.5 text-sm outline-none placeholder:text-muted focus:ring-1 focus:ring-white/40 disabled:opacity-50";

type LiveJob = UiJob & { stage?: string };

/** Form tạo nhạc AI (Simple / Custom / Cover) + danh sách job đang chạy. Free thấy form bị khoá → dialog nâng cấp; server vẫn kiểm Premium. Premium không giới hạn lượt. */
export default function AiMusicStudio({ initialJobs, songs }: { initialJobs: UiJob[]; songs: CoverChoice[] }) {
  const router = useRouter();
  const isPremium = useEntitlement((s) => s.isPremium);
  const showUpgrade = useUpgrade((s) => s.show);
  const locked = isPremium === false;

  const [mode, setMode] = useState<"simple" | "custom" | "cover">("simple");
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState("");
  const [prompt, setPrompt] = useState("");
  const [title, setTitle] = useState("");
  const [style, setStyle] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [vocal, setVocal] = useState<"" | VocalGender>("");
  const [instrumental, setInstrumental] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [jobs, setJobs] = useState<LiveJob[]>(initialJobs);

  const pendingKey = jobs.filter((j) => j.status === "pending").map((j) => j.id).join(",");
  const polling = useRef(false);

  // Hỏi server mỗi vài giây cho từng job đang chạy; xong thì tải lại danh sách bài. Không gọi chồng nhau, tạm nghỉ khi tab ẩn.
  useEffect(() => {
    if (!pendingKey) return;
    const ids = pendingKey.split(",");
    let alive = true;
    const tick = async () => {
      if (polling.current || document.visibilityState === "hidden") return;
      polling.current = true;
      try {
        for (const id of ids) {
          const v = await refreshMusicJob(id).catch(() => undefined);
          if (!alive || v === undefined) continue; // lỗi mạng: thử lại lần sau
          if (v === null) { setJobs((js) => js.filter((j) => j.id !== id)); continue; }
          if (v.status === "pending") setJobs((js) => js.map((j) => (j.id === id ? { ...j, stage: v.stage } : j)));
          else if (v.status === "failed") setJobs((js) => js.map((j) => (j.id === id ? { ...j, status: "failed", error: v.error } : j)));
          else { setJobs((js) => js.filter((j) => j.id !== id)); toast("Your song is ready"); router.refresh(); }
        }
      } finally { polling.current = false; }
    };
    const timer = setInterval(tick, POLL_MS);
    const first = setTimeout(tick, 1500);
    return () => { alive = false; clearInterval(timer); clearTimeout(first); };
  }, [pendingKey, router]);

  const canSubmit = !busy && (mode === "simple" ? prompt.trim().length >= 3 : mode === "cover" ? !!source && direction.trim().length >= 3 : !!title.trim() && (!!style.trim() || (!instrumental && !!lyrics.trim())));
  const picked = songs.find((x) => x.id === source);
  const q = search.trim().toLowerCase();
  const matches = songs.filter((x) => !q || `${x.title} ${x.artist}`.toLowerCase().includes(q)).slice(0, 50);

  const submit = async () => {
    if (locked) return showUpgrade("AI music is for Premium members.");
    setError("");
    setBusy(true);
    const input = mode === "simple" ? { mode, prompt, instrumental }
      : mode === "cover" ? { mode, trackId: source, style: direction, instrumental, vocalGender: vocal || null }
      : { mode, title, style, lyrics, instrumental, vocalGender: vocal || null };
    const res = await generateMusic(input).catch((): GenerateResult => ({ error: "Couldn't start your song. Please try again." }));
    setBusy(false);
    if (res.error !== undefined) {
      if (res.premium) showUpgrade("AI music is for Premium members.");
      return setError(res.error);
    }
    setJobs((js) => [{ id: res.jobId, label: res.label, status: "pending", stage: "starting" }, ...js]);
    toast("Creating your song — this usually takes a minute or two");
  };

  const dismiss = async (id: string) => {
    setJobs((js) => js.filter((j) => j.id !== id));
    await dismissMusicJob(id);
  };

  const vocals = (
    <label className="flex items-center gap-2 text-sm text-muted">{mode === "cover" ? "AI voice" : "Vocals"}
      <select value={vocal} onChange={(e) => setVocal(e.target.value as "" | VocalGender)} disabled={busy} className="rounded bg-white/10 px-2 py-1 text-white outline-none">
        <option value="" className="bg-[#282828]">Any</option><option value="f" className="bg-[#282828]">Female</option><option value="m" className="bg-[#282828]">Male</option>
      </select>
    </label>
  );

  return (
    <div className="px-6 pb-4">
      {locked && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white/5 p-4 text-sm">
          <p className="flex items-center gap-2"><Lock size={18} weight="fill" className="text-brand" />Creating songs with AI is a Premium feature — and there&apos;s no limit on how many you make.</p>
          <button onClick={() => showUpgrade("AI music is for Premium members.")} className="rounded-full bg-white px-5 py-2 font-bold text-black hover:scale-105">See Premium plans</button>
        </div>
      )}

      <div className="rounded-lg bg-elevated p-5">
        <div role="tablist" aria-label="Creation mode" className="mb-4 flex w-fit gap-1 rounded-full bg-black/40 p-1 text-sm font-bold">
          {(["simple", "custom", "cover"] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`rounded-full px-5 py-1.5 ${mode === m ? "bg-white text-black" : "text-muted hover:text-white"}`}>{m === "simple" ? "Simple" : m === "custom" ? "Custom" : "Cover"}</button>
          ))}
        </div>

        {mode === "cover" ? (
          <div className="space-y-4">
            <div>
              <label htmlFor="ai-cover-song" className="mb-1 block text-sm font-bold">Song to cover</label>
              <input id="ai-cover-song" value={search} onChange={(e) => setSearch(e.target.value)} disabled={busy} placeholder="Search songs or artists" className={field} />
              <ul className="mt-2 max-h-48 overflow-y-auto rounded bg-black/30">
                {matches.map((x) => (
                  <li key={x.id}>
                    <button type="button" aria-pressed={x.id === source} disabled={busy} onClick={() => setSource(x.id)}
                      className={`flex w-full justify-between gap-3 px-3 py-2 text-left text-sm ${x.id === source ? "bg-white/15 font-bold text-brand" : "hover:bg-white/10"}`}>
                      <span className="truncate">{x.title}</span><span className="shrink-0 text-muted">{x.artist}</span>
                    </button>
                  </li>
                ))}
                {!matches.length && <li className="px-3 py-2 text-sm text-muted">No songs found.</li>}
              </ul>
              {picked && <p className="mt-2 text-sm">Covering <b>{picked.title}</b><span className="text-muted"> · {picked.artist}</span></p>}
            </div>
            <div>
              <label htmlFor="ai-direction" className="mb-1 block text-sm font-bold">How should the cover sound?</label>
              <textarea id="ai-direction" value={direction} onChange={(e) => setDirection(e.target.value)} maxLength={STYLE_MAX} rows={3} disabled={busy} placeholder="e.g. Slow acoustic ballad with soft piano" className={`${field} resize-none`} />
            </div>
            {!instrumental && vocals}
          </div>
        ) : mode === "simple" ? (
          <>
            <label className="mb-1 block text-sm font-bold" htmlFor="ai-prompt">Describe your song</label>
            <textarea id="ai-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={PROMPT_MAX} rows={3} disabled={busy} placeholder="e.g. An upbeat acoustic song about a summer road trip" className={`${field} resize-none`} />
            <div className="mt-3 flex flex-wrap gap-2">
              {EXAMPLES.map((p) => <button key={p} type="button" disabled={busy} onClick={() => setPrompt(p)} className="rounded-full bg-white/10 px-3 py-1 text-sm hover:bg-white/20 disabled:opacity-50">{p}</button>)}
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div>
              <label htmlFor="ai-title" className="mb-1 block text-sm font-bold">Title</label>
              <input id="ai-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TITLE_MAX} disabled={busy} placeholder="Night Drive" className={field} />
            </div>
            <div>
              <label htmlFor="ai-style" className="mb-1 block text-sm font-bold">Style</label>
              <input id="ai-style" value={style} onChange={(e) => setStyle(e.target.value)} maxLength={STYLE_MAX} disabled={busy} placeholder="synthwave, 80s, dreamy female vocals" className={field} />
            </div>
            {!instrumental && (
              <div>
                <label htmlFor="ai-lyrics" className="mb-1 block text-sm font-bold">Lyrics <span className="font-normal text-muted">(optional if you set a style)</span></label>
                <textarea id="ai-lyrics" value={lyrics} onChange={(e) => setLyrics(e.target.value)} maxLength={LYRICS_MAX} rows={6} disabled={busy} placeholder={"[Verse]\nNeon lights are fading…"} className={`${field} resize-y`} />
              </div>
            )}
            {!instrumental && vocals}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={instrumental} onChange={(e) => setInstrumental(e.target.checked)} disabled={busy} className="size-4 accent-[#1ed760]" />Instrumental (no vocals)</label>
          <button onClick={submit} disabled={!locked && !canSubmit} className="flex items-center gap-2 rounded-full bg-brand px-8 py-3 font-bold text-black hover:scale-105 disabled:opacity-50 disabled:hover:scale-100">
            {busy ? <><SpinnerGap size={18} className="animate-spin" />Starting…</> : <>{locked ? <Lock size={16} weight="fill" /> : <MusicNotesPlus size={18} weight="bold" />}{mode === "cover" ? "Create cover" : "Create song"}</>}
          </button>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
        <p className="mt-3 text-xs text-muted">Each request makes two versions. Songs are private to you. {mode === "cover" ? "The chosen song's audio and lyrics and your instructions are" : "Your description and lyrics are"} sent to our AI music provider.</p>
      </div>

      {jobs.length > 0 && (
        <ul aria-live="polite" className="mt-4 space-y-2">
          {jobs.map((j) => (
            <li key={j.id} className="flex items-center gap-3 rounded-lg bg-white/5 px-4 py-3 text-sm">
              {j.status === "pending" ? <SpinnerGap size={20} className="shrink-0 animate-spin text-brand" /> : <Warning size={20} weight="fill" className="shrink-0 text-red-400" />}
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{j.label}</p>
                <p className={j.status === "failed" ? "text-red-300" : "text-muted"}>{j.status === "failed" ? j.error ?? "This song couldn't be created." : STAGE[j.stage ?? ""] ?? "Composing… usually 1–2 minutes"}</p>
              </div>
              {j.status === "failed" && <button aria-label="Dismiss" onClick={() => dismiss(j.id)} className="text-muted hover:text-white"><X size={18} /></button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
