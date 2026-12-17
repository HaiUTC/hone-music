import { User } from "@phosphor-icons/react/dist/ssr";
import LogoMark from "@/components/logo-mark";
import { RADIO_COLORS, type RadioCard } from "@/use-cases/radios";

type Art = Pick<RadioCard, "name" | "color" | "image" | "sides">;

function Face({ src, className, ring }: { src: string | null; className: string; ring?: string }) {
  return (
    <span className={`absolute flex aspect-square items-center justify-center overflow-hidden rounded-full bg-hover text-muted ${className}`} style={ring ? { boxShadow: `0 0 0 1.5cqw ${ring}` } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" className="size-full object-cover" /> : <User size="45%" />}
    </span>
  );
}

/** Ảnh bìa radio vẽ bằng CSS: nghệ sĩ gốc ở giữa, hai nghệ sĩ góp mặt ở hai bên. Cỡ theo bề rộng bìa (cqw). */
export function RadioCover({ radio, className = "" }: { radio: Art; className?: string }) {
  const bg = RADIO_COLORS[radio.color].hex;
  return (
    <span aria-hidden className={`@container relative block aspect-square overflow-hidden rounded text-left text-black ${className}`} style={{ background: bg }}>
      <LogoMark className="!absolute left-[4cqw] top-[4cqw] size-[9cqw]" />
      <span className="absolute top-[5.5cqw] right-[5cqw] text-[5.5cqw] font-black tracking-widest">RADIO</span>
      {radio.sides.length > 0 && <Face src={radio.sides[0]} className="top-[25cqw] -left-[11cqw] w-[37cqw]" />}
      {radio.sides.length > 1 && <Face src={radio.sides[1]} className="top-[25cqw] -right-[11cqw] w-[37cqw]" />}
      <Face src={radio.image} className="top-[18cqw] left-[24cqw] w-[52cqw]" ring={bg} />
      <span className={`absolute right-[5cqw] bottom-[6cqw] left-[5cqw] truncate leading-tight font-black ${radio.name.length > 11 ? "text-[9cqw]" : "text-[13cqw]"}`}>{radio.name}</span>
    </span>
  );
}

/** Nền đầu trang radio: ba hình tròn lớn sau tiêu đề. */
export function RadioBanner({ radio }: { radio: Art }) {
  const bg = RADIO_COLORS[radio.color].hex;
  return (
    <span aria-hidden className="@container absolute inset-0 overflow-hidden" style={{ background: `linear-gradient(180deg, ${bg}, ${bg}55)` }}>
      {radio.sides.length > 0 && <Face src={radio.sides[0]} className="top-8 left-[12cqw] w-[min(30cqw,17rem)]" />}
      {radio.sides.length > 1 && <Face src={radio.sides[1]} className="top-8 right-[12cqw] w-[min(30cqw,17rem)]" />}
      <Face src={radio.image} className="-top-4 left-1/2 w-[min(44cqw,24rem)] -translate-x-1/2" ring={bg} />
      <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
    </span>
  );
}
