import Link from "next/link";
import { MusicNotes } from "@phosphor-icons/react/dist/ssr";

export default function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 text-xl font-bold">
      <span className="flex size-8 items-center justify-center rounded-full bg-brand text-black">
        <MusicNotes weight="fill" size={18} />
      </span>
      Hone
    </Link>
  );
}
