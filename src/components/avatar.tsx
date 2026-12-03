/** Avatar tròn: ảnh nếu có, không thì chữ cái đầu. */
export default function Avatar({ src, name, size = 24 }: { src?: string | null; name: string; size?: number }) {
  const style = { width: size, height: size, fontSize: size * 0.45 };
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt="" style={style} className="shrink-0 rounded-full object-cover" />;
  return <span style={style} className="flex shrink-0 items-center justify-center rounded-full bg-brand font-bold text-black">{(name[0] ?? "?").toUpperCase()}</span>;
}
