import LogoMark from "@/components/logo-mark";

/** Avatar tròn: ảnh nếu có, không thì chữ cái đầu. `hone` (tài khoản admin) → logo Rhythm thay avatar. */
export default function Avatar({ src, name, size = 24, hone }: { src?: string | null; name: string; size?: number; hone?: boolean }) {
  const style = { width: size, height: size, fontSize: size * 0.45 };
  if (hone) return <span style={{ width: size, height: size }} className="flex shrink-0"><LogoMark className="size-full" /></span>;
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt="" style={style} className="shrink-0 rounded-full object-cover" />;
  return <span style={style} className="flex shrink-0 items-center justify-center rounded-full bg-brand font-bold text-black">{(name[0] ?? "?").toUpperCase()}</span>;
}
