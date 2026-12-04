import { MusicNotes } from "@phosphor-icons/react/dist/ssr";

/** Biểu tượng Hone (vòng tròn xanh + nốt nhạc). Kích thước đặt bằng className (vd. "size-8"); dùng làm avatar của admin. */
export default function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-brand text-black ${className}`}>
      <MusicNotes weight="fill" size="55%" />
    </span>
  );
}
