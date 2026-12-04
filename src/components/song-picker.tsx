"use client";

import { useEffect, useState } from "react";
import { CheckCircle, MagnifyingGlass, PlusCircle } from "@phosphor-icons/react/dist/ssr";
import { addTrack } from "@/app/(app)/playlist/actions";
import Cover from "@/components/cover";
import type { PlayerTrack } from "@/domain/types";
import { supabaseBrowser } from "@/infra/supabase/browser";
import { useAddPanel } from "@/stores/add-panel-store";
import { useUserId } from "@/hooks/use-user-id";
import { getPlayed } from "@/stores/recently-played";
import type { Hit } from "@/use-cases/search";

type Row = Pick<PlayerTrack, "id" | "title" | "artist" | "cover">;

/**
 * Ô tìm bài + danh sách để thêm vào playlist. Ô trống → bài đã nghe gần đây (localforage, tối đa 20);
 * gõ → tìm bài (debounce). Dòng đã có trong playlist hiện dấu ✓.
 */
export default function SongPicker({ playlistId, className = "" }: { playlistId: string; className?: string }) {
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState<Row[] | null>(null);
  const [found, setFound] = useState<{ q: string; rows: Row[] }>({ q: "", rows: [] });
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const query = q.trim();
  const version = useAddPanel((s) => s.version);

  const userId = useUserId();
  useEffect(() => { if (userId) getPlayed(userId).then(setRecent); }, [userId]);

  // bài nào đã nằm trong playlist (tải lại khi gỡ bài ở danh sách để dấu ✓ không bị cũ)
  useEffect(() => {
    supabaseBrowser().from("playlist_tracks").select("track_id").eq("playlist_id", playlistId)
      .then(({ data }) => setAdded(new Set((data ?? []).map((r) => r.track_id as string))));
  }, [playlistId, version]);

  useEffect(() => {
    if (!query) return;
    let stale = false;
    const t = setTimeout(async () => {
      try {
        const hits: Hit[] = await (await fetch(`/api/suggest?kind=songs&q=${encodeURIComponent(query)}`)).json();
        if (!stale) setFound({ q: query, rows: hits.flatMap((h) => (h.track ? [h.track] : [])) });
      } catch { if (!stale) setFound({ q: query, rows: [] }); }
    }, 250);
    return () => { stale = true; clearTimeout(t); };
  }, [query]);

  const add = async (id: string) => {
    setError("");
    setAdded((s) => new Set(s).add(id)); // hiện ✓ ngay, lỗi thì bỏ
    const res = await addTrack(playlistId, id);
    if (res.error) {
      setAdded((s) => { const n = new Set(s); n.delete(id); return n; });
      setError(res.error);
    }
  };

  const loading = query ? found.q !== query : recent === null;
  const rows = query ? (found.q === query ? found.rows : []) : recent ?? [];

  return (
    <div className={className}>
      <label className="flex items-center gap-3 rounded-md bg-white/10 px-3 py-2.5 focus-within:ring-1 focus-within:ring-white/40">
        <MagnifyingGlass size={20} className="text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for songs" aria-label="Search for songs" maxLength={100}
          className="w-full bg-transparent text-sm outline-none placeholder:text-muted" />
      </label>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      {!query && !loading && rows.length > 0 && <h3 className="mt-4 mb-1 px-2 text-sm font-bold">Recently played</h3>}

      <ul className="mt-2">
        {loading && [0, 1, 2, 3].map((i) => <li key={i} className="flex items-center gap-3 p-2"><span className="size-12 animate-pulse rounded bg-white/10" /><span className="h-3 w-32 animate-pulse rounded bg-white/10" /></li>)}
        {!loading && !rows.length && (
          <li className="px-2 py-6 text-sm text-muted">{query ? `No songs found for "${query}"` : "Songs you play will show up here. Try searching above."}</li>
        )}
        {!loading && rows.map((t) => (
          <li key={t.id} className="flex items-center gap-3 rounded p-2 hover:bg-white/10">
            <Cover src={t.cover} className="size-12 shrink-0" />
            <span className="min-w-0 flex-1">
              <p className="truncate">{t.title}</p>
              <p className="truncate text-sm text-muted">{t.artist}</p>
            </span>
            {added.has(t.id)
              ? <CheckCircle weight="fill" size={24} className="shrink-0 text-brand" aria-label="Added" />
              : <button aria-label={`Add ${t.title}`} onClick={() => add(t.id)} className="shrink-0 text-muted hover:scale-110 hover:text-white"><PlusCircle size={24} /></button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
