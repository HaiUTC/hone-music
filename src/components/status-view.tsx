import Link from "next/link";
import { WarningCircle } from "@phosphor-icons/react/dist/ssr";

/** Khối thông báo giữa trang (404 / lỗi): tiêu đề, một dòng giải thích, nút hành động. */
export default function StatusView({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <WarningCircle size={56} className="text-muted" />
      <h1 className="text-[2rem] leading-tight font-extrabold tracking-tight">{title}</h1>
      <p className="max-w-sm text-muted">{text}</p>
      <div className="mt-2 flex items-center gap-3">
        {children}
        <Link href="/" className="rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105">Home</Link>
      </div>
    </div>
  );
}
