import type { ReactNode } from "react";
import { MusicNotesSimple } from "@phosphor-icons/react/dist/ssr";
import { formatSongs } from "@/use-cases/format-duration";

/** Đầu trang của "playlist ảo" (Release Radar, sau này Daily Mix…): ảnh ghép 4 bìa (hoặc 1 bìa / khối màu nếu thiếu), tên, mô tả, số bài. */
export default function MixHeader({ title, description, covers, songs, totalSeconds, gradient = "from-[#1e5d4a]" }: { title: string; description?: ReactNode; covers: (string | null)[]; songs: number; totalSeconds: number; gradient?: string }) {
  const shown = covers.filter((c): c is string => !!c);
  const tiles = shown.length >= 4 ? shown.slice(0, 4) : shown.slice(0, 1);
  return (
    <div className={`flex flex-col items-start gap-4 bg-gradient-to-b ${gradient} to-transparent p-4 pt-12 sm:flex-row sm:items-end sm:gap-6 md:p-6 md:pt-16`}>
      <div className={`grid size-44 sm:size-[232px] shrink-0 overflow-hidden rounded bg-hover shadow-2xl shadow-black/50 ${tiles.length === 4 ? "grid-cols-2 grid-rows-2" : ""}`}>
        {tiles.length ? tiles.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={src} alt="" className="size-full object-cover" />
        )) : <span className="flex items-center justify-center text-muted"><MusicNotesSimple size={96} /></span>}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-bold">Made for you</p>
        <h1 className="my-2 text-[clamp(2.5rem,6vw,5rem)] leading-none font-black">{title}</h1>
        {description && <p className="mb-2 max-w-2xl text-sm text-muted">{description}</p>}
        <p className="text-sm text-muted">{formatSongs(songs, totalSeconds)}</p>
      </div>
    </div>
  );
}
