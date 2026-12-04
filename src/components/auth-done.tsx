import Link from "next/link";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr";

export default function AuthDone({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center overflow-y-auto gap-6 px-6 text-center">
      <CheckCircle weight="fill" size={56} className="text-brand" />
      <h1 className="text-[2.5rem] leading-[1.1] font-extrabold tracking-tight">{title}</h1>
      <p className="max-w-sm text-muted">{text}</p>
      <Link href="/login" className="w-full max-w-[22rem] rounded-full bg-[#3be477] py-3.5 font-bold text-black hover:scale-[1.02] hover:bg-brand">Log in</Link>
    </div>
  );
}
