import Link from "next/link";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { loginPath } from "@/use-cases/safe-next";

/** `next` = trang cần quay lại sau khi đăng nhập (nút Log in mang nó theo). */
export default function AuthDone({ title, text, next }: { title: string; text: string; next?: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center overflow-y-auto gap-6 px-6 text-center">
      <CheckCircle weight="fill" size={56} className="text-brand" />
      <h1 className="text-[2.5rem] leading-[1.1] font-extrabold tracking-tight">{title}</h1>
      <p className="max-w-sm text-muted">{text}</p>
      <Link href={loginPath(next)} className="w-full max-w-[22rem] rounded-full bg-[#3be477] py-3.5 font-bold text-black hover:scale-[1.02] hover:bg-brand">Log in</Link>
    </div>
  );
}
