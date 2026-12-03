import { MusicNotesSimple, User } from "@phosphor-icons/react/dist/ssr";

type Props = { src?: string | null; round?: boolean; person?: boolean; className?: string };

/** Ảnh bìa vuông (hoặc tròn cho nghệ sĩ); chưa có ảnh thì hiện khối xám + icon. */
export default function Cover({ src, round, person, className = "" }: Props) {
  const shape = round ? "rounded-full" : "rounded";
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={`aspect-square object-cover ${shape} ${className}`} />;
  }
  const Icon = person ? User : MusicNotesSimple;
  return (
    <span className={`flex aspect-square items-center justify-center bg-hover text-muted ${shape} ${className}`}>
      <Icon size="40%" />
    </span>
  );
}
