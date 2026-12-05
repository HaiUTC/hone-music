"use client";

import { useRef, useState } from "react";
import { MusicNotesSimple, PencilSimple, X } from "@phosphor-icons/react/dist/ssr";
import { createTrack, setTrackAccess, updateTrack } from "@/app/(admin)/admin/tracks/actions";
import TrackAiTags from "@/components/admin-track-ai-tags";
import Cover from "@/components/cover";
import SearchSelect from "@/components/search-select";
import { useDismiss } from "@/hooks/use-dismiss";
import { uploadAudio } from "@/infra/upload-audio";
import { uploadImage } from "@/infra/upload-image";
import { isSyncedLyrics, pickLyrics, type LyricsHit } from "@/use-cases/lyrics";
import type { TrackAccess } from "@/use-cases/track-key-access";
import { AUDIO_ACCEPT, LYRICS_MAX_CHARS, plainText } from "@/use-cases/track-upload";
import { toast } from "@/stores/toast-store";

export type TrackForm = {
  id: string; title: string; artistId: string; duration: number; cover: string | null; access: TrackAccess;
  lyrics: string; lyricsSource: "lrclib" | "manual" | null;
};
type Artist = { id: string; name: string; image: string | null };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
const field = "w-full rounded bg-white/10 px-3 py-2.5 text-sm outline-none placeholder:text-muted focus:ring-1 focus:ring-white/40";
const smallBtn = "rounded-full border border-white/40 px-3 py-1 text-xs font-bold hover:border-white disabled:opacity-50";

/** Modal thêm / sửa bài (có `track` = sửa). Id bài mới sinh sẵn ở client để file upload vào đúng thư mục `tracks/<id>/`. */
export default function TrackModal({ track, artists, defaultArtist = "", onClose }: { track?: TrackForm; artists: Artist[]; defaultArtist?: string; onClose: () => void }) {
  const [id] = useState(() => track?.id ?? crypto.randomUUID());
  const [title, setTitle] = useState(track?.title ?? "");
  const [artistId, setArtistId] = useState(track?.artistId ?? defaultArtist);
  // audio: undefined key = giữ file hiện tại (khi sửa); photo.key: undefined = giữ, null = gỡ, chuỗi = ảnh mới (chỉ áp dụng khi Save)
  const [audio, setAudio] = useState<{ key?: string; duration: number; name: string } | null>(track ? { duration: track.duration, name: "Current file" } : null);
  const [photo, setPhoto] = useState<{ key?: string | null; preview: string | null }>({ preview: track?.cover ?? null });
  // access: bài mới chọn TRƯỚC khi upload (key + bucket phụ thuộc access). Bài đã lưu đổi qua setTrackAccess (chuyển file sang bucket khác) ngay khi chọn.
  // Mặc định Free tới khi Worker `hone-stream` được deploy (bài Premium chưa phát được trước đó).
  const [access, setAccess] = useState<TrackAccess>(track?.access ?? "free");
  const [lyrics, setLyrics] = useState(track?.lyrics ?? "");
  const [source, setSource] = useState<"lrclib" | "manual" | null>(track?.lyricsSource ?? null);
  const [hits, setHits] = useState<LyricsHit[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "audio" | "cover" | "lyrics" | "save" | "access">("");
  const card = useRef<HTMLDivElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const lrcInput = useRef<HTMLInputElement>(null);
  useDismiss(card, true, onClose);

  const run = async (kind: typeof busy, fn: () => Promise<void>) => {
    setError(""); setBusy(kind);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong"); } finally { setBusy(""); }
  };

  const chooseAudio = (f?: File) => f && run("audio", async () => {
    const { key, duration } = await uploadAudio(f, id, audio?.key, access);
    setAudio({ key, duration, name: f.name });
    if (!title.trim()) setTitle(plainText(f.name.replace(/\.[^.]+$/, "")));
    if (audioInput.current) audioInput.current.value = "";
  });
  const choosePhoto = (f?: File) => f && run("cover", async () => {
    const { key, preview } = await uploadImage(f, { trackId: id }, photo.key);
    setPhoto({ key, preview });
    if (photoInput.current) photoInput.current.value = "";
  });

  const findLyrics = () => run("lyrics", async () => {
    const q = new URLSearchParams({ title: plainText(title), artist: plainText(artists.find((a) => a.id === artistId)?.name ?? ""), duration: String(audio?.duration ?? "") });
    const r = await fetch(`/api/lyrics/search?${q}`);
    const data = await r.json();
    if (!r.ok) throw new Error(data.error ?? "Couldn't search for lyrics");
    setHits(data.hits);
  });
  const applyHit = (h: LyricsHit) => { setLyrics(pickLyrics(h).text); setSource("lrclib"); setHits(null); };
  const chooseLrc = (f?: File) => f && run("lyrics", async () => {
    if (f.size > LYRICS_MAX_CHARS) throw new Error("Lyrics file is too large (max 50 KB)");
    setLyrics(await f.text()); setSource("manual"); setHits(null);
    if (lrcInput.current) lrcInput.current.value = "";
  });

  const save = () => run("save", async () => {
    const input = { title, artistId, audioKey: audio?.key, duration: audio?.key ? audio.duration : undefined, access, coverKey: photo.key, lyrics, lyricsSource: source };
    const res = await (track ? updateTrack(id, input) : createTrack(id, input));
    if (res.error) throw new Error(res.error);
    toast(track ? "Song saved" : "Song added");
    onClose();
  });

  // đổi access: có file mới chưa lưu thì khoá (key của nó đã gắn với access cũ → phải chọn lại file); bài đã lưu thì chuyển file ngay
  const unsavedAudio = !!audio?.key;
  const changeAccess = (next: TrackAccess) => {
    if (next === access) return;
    if (!track) { setAccess(next); return; }
    void run("access", async () => {
      const res = await setTrackAccess(id, next);
      if (res.error) throw new Error(res.error);
      setAccess(next);
      toast(next === "premium" ? "Song is now Premium-only" : "Song is now free for everyone");
    });
  };

  const kind = !lyrics.trim() ? "No lyrics" : isSyncedLyrics(lyrics) ? "Synced lyrics" : "Plain lyrics";
  const ready = !!title.trim() && !!artistId && !!audio && busy === "";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div ref={card} role="dialog" aria-label={track ? "Edit song" : "New song"} className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-[#282828] p-6 text-left shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold">{track ? "Edit song" : "New song"}</h2>
          <button aria-label="Close" onClick={onClose} className="text-muted hover:text-white"><X size={24} /></button>
        </div>

        <div className="grid grid-cols-[150px_1fr] gap-4">
          <div>
            <button type="button" aria-label="Choose cover" disabled={busy === "cover"} onClick={() => photoInput.current?.click()} className="group relative block w-full">
              <Cover src={photo.preview} className="size-[150px] w-full shadow-lg shadow-black/40" />
              <span className={`absolute inset-0 flex flex-col items-center justify-center gap-1 rounded bg-black/60 text-xs font-bold ${busy === "cover" ? "" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}>
                <PencilSimple size={32} />{busy === "cover" ? "Uploading…" : "Choose cover"}
              </span>
            </button>
            <input ref={photoInput} type="file" accept="image/*" hidden onChange={(e) => choosePhoto(e.target.files?.[0])} />
            {photo.preview && busy !== "cover" && <button type="button" onClick={() => setPhoto({ key: null, preview: null })} className="mt-2 w-full text-center text-xs text-muted hover:text-white hover:underline">Remove cover</button>}
          </div>
          <div className="flex flex-col gap-3">
            <input aria-label="Title" value={title} maxLength={150} autoFocus placeholder="Song title" onChange={(e) => setTitle(e.target.value)} onBlur={() => setTitle(plainText(title))} className={field} />
            <SearchSelect ariaLabel="Artist" placeholder="Choose an artist…" value={artistId} onChange={setArtistId} options={artists.map((a) => ({ id: a.id, label: a.name, image: a.image }))} />
            <div className="flex items-center gap-3 rounded bg-white/10 px-3 py-2.5 text-sm">
              <label htmlFor="track-access" className="shrink-0 text-muted">Access</label>
              <select id="track-access" value={access} disabled={busy !== "" || unsavedAudio} onChange={(e) => changeAccess(e.target.value as TrackAccess)} className="rounded bg-elevated px-2 py-1 text-sm disabled:opacity-60">
                <option value="free">Free — everyone</option>
                <option value="premium">Premium only — stored privately</option>
              </select>
              <span className="min-w-0 flex-1 truncate text-xs text-muted">
                {busy === "access" ? "Moving the file…" : unsavedAudio ? "Pick the access before choosing audio (remove the new file to change it)" : access === "premium" ? "Only Premium members can play it" : ""}
              </span>
            </div>
            <div className="flex items-center gap-3 rounded bg-white/10 px-3 py-2.5 text-sm">
              <MusicNotesSimple size={20} className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate">{busy === "audio" ? "Uploading…" : audio ? `${audio.name} · ${mmss(audio.duration)}` : <span className="text-muted">MP3 or M4A, up to 15 MB</span>}</span>
              <button type="button" disabled={busy === "audio"} onClick={() => audioInput.current?.click()} className={smallBtn}>{audio ? "Replace" : "Choose audio"}</button>
              <input ref={audioInput} type="file" accept={AUDIO_ACCEPT} hidden onChange={(e) => chooseAudio(e.target.files?.[0])} />
            </div>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="mr-1 font-bold">Lyrics</h3>
            <span className={`text-xs ${kind === "Synced lyrics" ? "text-brand" : "text-muted"}`}>{kind}{source === "lrclib" && " · LRCLIB"}</span>
            <span className="flex-1" />
            <button type="button" onClick={findLyrics} disabled={!title.trim() || busy === "lyrics"} className={smallBtn}>{busy === "lyrics" ? "Searching…" : "Find lyrics"}</button>
            <button type="button" onClick={() => lrcInput.current?.click()} className={smallBtn}>Upload .lrc / .txt</button>
            <input ref={lrcInput} type="file" accept=".lrc,.txt,text/plain" hidden onChange={(e) => chooseLrc(e.target.files?.[0])} />
            {lyrics && <button type="button" onClick={() => { setLyrics(""); setSource(null); }} className="text-xs text-muted hover:text-white hover:underline">Clear</button>}
          </div>

          {hits && (
            <div className="mb-2 max-h-52 overflow-y-auto rounded bg-black/30 p-1">
              {hits.length === 0 ? <p className="p-3 text-sm text-muted">No lyrics found for this title. Paste them below or upload a file.</p> : hits.map((h) => (
                <div key={h.id} className="flex items-center gap-3 rounded px-3 py-2 text-sm hover:bg-white/10">
                  <span className="min-w-0 flex-1 truncate"><b>{h.trackName}</b> <span className="text-muted">· {h.artistName} · {mmss(h.duration)}</span></span>
                  <span className={`text-xs font-bold ${h.syncedLyrics ? "text-brand" : "text-muted"}`}>{h.syncedLyrics ? "Synced" : "Plain"}</span>
                  <button type="button" onClick={() => applyHit(h)} className={smallBtn}>Use</button>
                </div>
              ))}
            </div>
          )}

          <textarea aria-label="Lyrics" value={lyrics} placeholder={"Paste lyrics here. Synced lyrics look like:\n[00:12.50] First line\n[00:17.80] Second line"}
            onChange={(e) => { setLyrics(e.target.value); setSource(e.target.value.trim() ? "manual" : null); }} className={`${field} h-44 resize-y font-mono text-xs`} />
        </div>

        {track && <TrackAiTags trackId={id} />}

        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <div className="mt-4 flex justify-end">
          <button onClick={save} disabled={!ready} className="rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105 disabled:opacity-60 disabled:hover:scale-100">{busy === "save" ? "Saving…" : "Save"}</button>
        </div>
      </div>
    </div>
  );
}
