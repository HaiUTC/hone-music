"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { MagnifyingGlass, Play, X } from "@phosphor-icons/react/dist/ssr";
import Cover from "@/components/cover";
import { useUserId } from "@/hooks/use-user-id";
import { useEntitlement } from "@/stores/entitlement-store";
import { usePlayer } from "@/stores/player-store";
import { isLocked } from "@/use-cases/is-locked";
import { addRecent, clearRecents, getRecents, removeRecent } from "@/stores/recent-searches";
import type { ListTrack } from "@/domain/types";
import type { Hit } from "@/use-cases/search";

const LABEL = { artist: "Artist", song: "Song", playlist: "Playlist" };
const sub = (h: Hit) => (h.kind === "artist" ? "Artist" : `${LABEL[h.kind]} • ${h.subtitle}`);
const canPlay = (h: Hit, premium: boolean | null) => (h.kind === "song" ? !!h.track?.src && !isLocked(h.track, premium) : h.kind === "artist");

/**
 * Ô tìm kiếm ở header.
 * - Gõ → popover mở ngay (skeleton khi đang tải) rồi hiện gợi ý bài / nghệ sĩ / playlist; ô trống → "Recent searches" (IndexedDB, tối đa 20).
 * - Rê chuột vào mục có bài để phát → hiện nút play ở giữa ảnh; bấm = phát luôn (nghệ sĩ → phát các bài của họ), popover vẫn mở.
 * - Recent chỉ được lưu khi PHÁT một bài / nghệ sĩ (không lưu khi chỉ chuyển trang).
 * - Enter: có mục đang chọn (↑ ↓) thì mở mục đó, không thì tìm đầy đủ; ô trống + Enter không làm gì.
 */
export default function SearchBox() {
  const router = useRouter();
  const userId = useUserId();
  const isPremium = useEntitlement((s) => s.isPremium);
  const [value, setValue] = useState(useSearchParams().get("q") ?? "");
  const [open, setOpen] = useState(false);
  const listId = useId(); // header và trang /search (iPhone) đều có ô tìm kiếm → id phải khác nhau
  const [found, setFound] = useState<{ q: string; hits: Hit[] }>({ q: "", hits: [] });
  const [recents, setRecents] = useState<Hit[]>([]);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const q = value.trim();
  const loaded = found.q === q;
  const items = q ? (loaded ? found.hits : []) : recents;

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  // gợi ý khi gõ (debounce 200ms, bỏ kết quả của từ khoá cũ)
  useEffect(() => {
    if (!q) return;
    let stale = false;
    const t = setTimeout(async () => {
      try {
        const hits: Hit[] = await (await fetch(`/api/suggest?q=${encodeURIComponent(q)}`)).json();
        if (!stale) { setFound({ q, hits }); setActive(-1); }
      } catch { if (!stale) setFound({ q, hits: [] }); }
    }, 200);
    return () => { stale = true; clearTimeout(t); };
  }, [q]);

  // đọc recent searches (IndexedDB) mỗi lần mở popover
  const openBox = () => { if (!open && userId) getRecents(userId).then(setRecents); setOpen(true); };

  // phát bài / nghệ sĩ + lưu vào recent; KHÔNG đóng popover
  const playHit = async (h: Hit) => {
    if (userId) addRecent(userId, h).then(setRecents);
    if (h.kind === "song") {
      if (h.track?.src) usePlayer.getState().play([h.track], 0, { type: "search" });
    } else if (h.kind === "artist") {
      try {
        const tracks: ListTrack[] = await (await fetch(`/api/tracks?artist=${h.id}`)).json();
        usePlayer.getState().play(tracks.filter((t) => t.src), 0, { type: "search" });
      } catch {}
    }
  };

  // bấm vào dòng: bài → phát (như nút play) rồi đóng; nghệ sĩ / playlist → chuyển trang (không lưu recent)
  const pick = (h: Hit) => {
    setOpen(false);
    input.current?.blur();
    if (h.kind === "song") playHit(h);
    else router.push(h.href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); openBox(); setActive((a) => Math.min(a + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
    else if (e.key === "Escape") setOpen(false);
  };

  const showPopover = open && (!!q || items.length > 0);

  return (
    <div ref={box} className="relative w-full">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (active >= 0 && items[active]) return pick(items[active]);
          if (q) { setOpen(false); router.push(`/search?q=${encodeURIComponent(q)}`); }
        }}
        className="group flex h-12 items-center gap-3 rounded-full bg-elevated px-4 ring-white ring-inset hover:bg-hover focus-within:ring-2"
      >
        <MagnifyingGlass size={24} className="text-muted group-focus-within:text-white" />
        <input
          ref={input} value={value} autoComplete="off" placeholder="What do you want to play?" role="combobox" aria-expanded={showPopover} aria-controls={listId}
          onChange={(e) => { setValue(e.target.value); openBox(); setActive(-1); }}
          onFocus={openBox} onClick={openBox} onKeyDown={onKeyDown}
          className="w-full bg-transparent text-sm outline-none placeholder:text-muted"
        />
        {value && (
          <button type="button" aria-label="Clear search" onMouseDown={(e) => e.preventDefault()}
            onClick={() => { setValue(""); setActive(-1); openBox(); input.current?.focus(); }}
            className="text-muted hover:text-white">
            <X size={20} />
          </button>
        )}
      </form>

      {showPopover && (
        <div className="absolute top-full left-0 z-30 mt-2 max-h-[70vh] w-full overflow-y-auto rounded-lg bg-[#282828] p-2 shadow-2xl shadow-black/60">
          {!q && <h3 className="px-2 pt-2 pb-1 text-base font-bold">Recent searches</h3>}
          {q && loaded && items.length === 0 && <p className="p-3 text-sm text-muted">No results found for &quot;{q}&quot;</p>}
          {q && !loaded && (
            <ul aria-busy="true" aria-label="Loading">
              {Array.from({ length: 5 }, (_, i) => (
                <li key={i} className="flex items-center gap-3 p-2">
                  <span className="size-12 shrink-0 animate-pulse rounded bg-white/10" />
                  <span className="flex-1 space-y-2">
                    <span className="block h-3.5 w-2/5 animate-pulse rounded bg-white/10" />
                    <span className="block h-3 w-1/4 animate-pulse rounded bg-white/10" />
                  </span>
                </li>
              ))}
            </ul>
          )}
          <ul id={listId} role="listbox">
            {items.map((h, i) => (
              <li key={`${h.kind}-${h.id}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)}
                title={h.kind === "song" && isLocked(h.track, isPremium) ? "Premium only" : undefined}
                className={`group relative flex items-center rounded-md ${h.kind === "song" && isLocked(h.track, isPremium) ? "opacity-45" : i === active ? "bg-white/10" : ""}`}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(h)} className="flex min-w-0 flex-1 items-center gap-3 p-2 text-left">
                  <Cover src={h.image} round={h.kind === "artist"} person={h.kind === "artist"} className="size-12 shrink-0" />
                  <span className="min-w-0">
                    <p className="truncate">{h.title}</p>
                    <p className="truncate text-sm text-muted">{sub(h)}</p>
                    {h.match?.kind === "lyric" && <p className="truncate text-xs text-muted"><span className="mr-1 font-bold uppercase tracking-wide">Lyrics</span>“{h.match.text}”</p>}
                  </span>
                </button>
                {canPlay(h, isPremium) && (
                  <button type="button" aria-label={`Play ${h.title}`} onMouseDown={(e) => e.preventDefault()} onClick={() => playHit(h)}
                    className={`absolute top-2 left-2 flex size-12 items-center justify-center bg-black/55 text-white pointer-coarse:hidden opacity-0 group-hover:opacity-100 focus-visible:opacity-100 ${h.kind === "artist" ? "rounded-full" : "rounded"} ${i === active ? "opacity-100" : ""}`}>
                    <Play weight="fill" size={22} />
                  </button>
                )}
                {!q && (
                  <button type="button" aria-label={`Remove ${h.title}`} onMouseDown={(e) => e.preventDefault()}
                    onClick={() => userId && removeRecent(userId, h).then(setRecents)} className="mr-3 text-muted hover:text-white">
                    <X size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!q && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => userId && clearRecents(userId).then(setRecents)}
              className="mt-1 px-2 py-3 text-sm font-bold text-muted hover:text-white">
              Clear recent searches
            </button>
          )}
        </div>
      )}
    </div>
  );
}
