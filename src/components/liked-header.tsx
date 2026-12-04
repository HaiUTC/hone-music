import { Heart } from "@phosphor-icons/react/dist/ssr";
import { formatSongs } from "@/use-cases/format-duration";

export default function LikedHeader({ owner, songs, totalSeconds }: { owner: string; songs: number; totalSeconds: number }) {
  return (
    <div className="flex items-end gap-6 bg-gradient-to-b from-[#5038a0] to-transparent p-6 pt-16">
      <span className="flex size-[232px] shrink-0 items-center justify-center rounded bg-gradient-to-br from-[#450af5] to-[#c4efd9] shadow-2xl shadow-black/50"><Heart weight="fill" size={96} /></span>
      <div className="min-w-0">
        <p className="text-sm font-bold">Playlist</p>
        <h1 className="my-2 text-[clamp(3rem,7vw,6rem)] leading-none font-black">Liked Songs</h1>
        <p className="text-sm"><span className="font-bold">{owner}</span><span className="text-muted"> • {formatSongs(songs, totalSeconds)}</span></p>
      </div>
    </div>
  );
}
