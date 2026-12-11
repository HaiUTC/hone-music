import Link from "next/link";
import LogoMark from "@/components/logo-mark";
import { SITE_NAME } from "@/infra/site";

const LINKS = [["/terms", "Terms of Service"], ["/privacy", "Privacy Policy"], ["/refund", "Refund Policy"]] as const;

/** Khung chung của các trang pháp lý: công khai (cả khách chưa đăng nhập đọc được), cuộn riêng, có đường về trang chủ. */
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-dvh overflow-y-auto bg-panel text-white">
      <header className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-6 py-6">
        <Link href="/" className="flex items-center gap-2 font-black"><LogoMark className="size-8" />{SITE_NAME}</Link>
        <nav aria-label="Legal" className="flex flex-wrap justify-end gap-x-5 gap-y-1 text-sm text-muted">
          {LINKS.map(([href, label]) => <Link key={href} href={href} className="hover:text-white hover:underline">{label}</Link>)}
        </nav>
      </header>
      <main className="mx-auto max-w-3xl px-6 pb-20">{children}</main>
    </div>
  );
}
