"use client";

import { useEffect, useState } from "react";
import { getTrackAiInfo, reindexTrackAi, saveTrackAiTags, type TrackAiInfo } from "@/app/(admin)/admin/tracks/ai-actions";
import { MAX_MOODS, MOOD_VOCAB } from "@/use-cases/ai-constants";
import { toast } from "@/stores/toast-store";

const field = "w-full rounded bg-white/10 px-3 py-2 text-sm outline-none placeholder:text-muted focus:ring-1 focus:ring-white/40";
const smallBtn = "rounded-full border border-white/40 px-3 py-1 text-xs font-bold hover:border-white disabled:opacity-50";

/**
 * Thẻ AI của bài trong form admin (tự chứa): mood / energy / valence / genre / language do LLM gắn, admin sửa được
 * (lưu → source "admin", lập chỉ mục lại không ghi đè) + nút Re-index. Chỉ hiện khi sửa bài đã lưu.
 */
export default function TrackAiTags({ trackId }: { trackId: string }) {
  const [info, setInfo] = useState<TrackAiInfo | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "save" | "index">("");
  const [moods, setMoods] = useState<string[]>([]);
  const [energy, setEnergy] = useState(0.5);
  const [valence, setValence] = useState(0.5);
  const [genres, setGenres] = useState("");
  const [language, setLanguage] = useState("");

  const apply = (i: TrackAiInfo) => {
    setInfo(i);
    setMoods(i.tags?.moods ?? []); setEnergy(i.tags?.energy ?? 0.5); setValence(i.tags?.valence ?? 0.5);
    setGenres(i.tags?.genres.join(", ") ?? ""); setLanguage(i.tags?.language ?? "");
  };
  const load = async () => {
    const r = await getTrackAiInfo(trackId);
    if ("error" in r) setError(r.error); else apply(r);
  };
  useEffect(() => {
    let stale = false;
    getTrackAiInfo(trackId).then((r) => { if (stale) return; if ("error" in r) setError(r.error); else apply(r); }).catch(() => { if (!stale) setError("Couldn't load AI tags"); });
    return () => { stale = true; };
  }, [trackId]);

  const toggle = (m: string) => setMoods((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : cur.length >= MAX_MOODS ? cur : [...cur, m]));

  const run = async (kind: "save" | "index", fn: () => Promise<{ error?: string }>, done: string) => {
    setError(""); setBusy(kind);
    try {
      const r = await fn();
      if (r.error) setError(r.error); else { toast(done); await load(); }
    } catch { setError("Something went wrong"); } finally { setBusy(""); }
  };
  const save = () => run("save", () => saveTrackAiTags(trackId, { moods, energy, valence, genres, language }), "AI tags saved");
  const reindex = () => run("index", () => reindexTrackAi(trackId), "Song re-indexed");

  const source = info?.tags?.source;
  return (
    <div className="mt-5 rounded-lg bg-black/20 p-4" aria-label="AI tags">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="mr-1 font-bold">AI tags</h3>
        {info && <span className="text-xs text-muted">
          {source === "admin" ? "Edited by you (kept on re-index)" : source === "llm" ? "Tagged by AI" : "Not tagged yet"}
          {info.embeddedModel ? ` · search index ready (${info.chunks} lyric chunks)` : " · not indexed"}
        </span>}
        <span className="flex-1" />
        <button type="button" onClick={reindex} disabled={busy !== "" || !info?.aiReady} title={info && !info.aiReady ? "Set the AI_* environment variables first" : undefined} className={smallBtn}>{busy === "index" ? "Indexing…" : "Re-index"}</button>
      </div>

      {!info && !error && <p className="text-sm text-muted">Loading…</p>}
      {info && (
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-xs text-muted">Mood (up to {MAX_MOODS})</p>
            <div className="flex flex-wrap gap-1.5">
              {MOOD_VOCAB.map((m) => (
                <button key={m} type="button" aria-pressed={moods.includes(m)} onClick={() => toggle(m)}
                  className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${moods.includes(m) ? "bg-white text-black" : "bg-white/10 hover:bg-white/20"}`}>{m}</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <label className="text-xs text-muted">Energy · {energy.toFixed(2)}
              <input type="range" min={0} max={1} step={0.05} value={energy} onChange={(e) => setEnergy(Number(e.target.value))} className="mt-1 w-full accent-white" />
            </label>
            <label className="text-xs text-muted">Valence (mood positivity) · {valence.toFixed(2)}
              <input type="range" min={0} max={1} step={0.05} value={valence} onChange={(e) => setValence(Number(e.target.value))} className="mt-1 w-full accent-white" />
            </label>
          </div>
          <div className="grid grid-cols-[1fr_6rem] gap-3">
            <input aria-label="Genres" value={genres} placeholder="Genres, comma separated" onChange={(e) => setGenres(e.target.value)} className={field} />
            <input aria-label="Language" value={language} maxLength={5} placeholder="vi / en" onChange={(e) => setLanguage(e.target.value)} className={field} />
          </div>
          {info.tags?.summary && <p className="text-xs text-muted">{info.tags.summary}{info.tags.themes.length ? ` · ${info.tags.themes.join(", ")}` : ""}</p>}
          <div className="flex items-center gap-3">
            <button type="button" onClick={save} disabled={busy !== "" || !moods.length} className={smallBtn}>{busy === "save" ? "Saving…" : "Save tags"}</button>
            <span className="text-xs text-muted">Re-index to refresh the search index after changing tags.</span>
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </div>
  );
}
