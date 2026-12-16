import Link from "next/link";
import LogoMark from "@/components/logo-mark";

export default function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 text-xl font-bold">
      <LogoMark />
      Rhythm
    </Link>
  );
}
