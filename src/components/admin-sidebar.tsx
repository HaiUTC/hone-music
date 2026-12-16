"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ChartLineUp, CreditCard, ListBullets, MicrophoneStage, MusicNotes, Users } from "@phosphor-icons/react/dist/ssr";

/** Các mục của bảng quản trị. Thêm mục mới ở đây: sidebar và tiêu đề trang tự cập nhật. */
export const ADMIN_NAV = [
  { label: "Analytics", href: "/admin/analytics", icon: ChartLineUp },
  { label: "Subscribers", href: "/admin/subscribers", icon: CreditCard },
  { label: "Users", href: "/admin/users", icon: Users },
  { label: "Artists", href: "/admin/artists", icon: MicrophoneStage },
  { label: "Tracks", href: "/admin/tracks", icon: MusicNotes },
  { label: "Playlists", href: "/admin/playlists", icon: ListBullets },
] as const;

const active = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** Thanh bên của khu quản trị: dọc trên máy tính, ngang cuộn được trên màn hình hẹp. Riêng cho admin, không dùng chung với thanh bên của người dùng. */
export function AdminSidebar() {
  const path = usePathname();
  return (
    <aside aria-label="Admin" className="flex shrink-0 flex-col border-b border-white/10 bg-black md:w-60 md:border-r md:border-b-0">
      <div className="flex items-center gap-2 px-5 py-4 md:py-6">
        <span className="text-xl font-extrabold tracking-tight">Rhythm</span>
        <span className="rounded bg-brand px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider text-black uppercase">Admin</span>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-visible md:pb-0">
        {ADMIN_NAV.map(({ label, href, icon: Icon }) => {
          const on = active(path, href);
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined}
              className={`flex shrink-0 items-center gap-3 rounded-md px-3 py-2.5 text-sm font-bold ${on ? "bg-white/10 text-white" : "text-muted hover:bg-white/5 hover:text-white"}`}>
              <Icon size={20} weight={on ? "fill" : "regular"} />{label}
            </Link>
          );
        })}
      </nav>
      <div className="hidden border-t border-white/10 p-3 md:block">
        <Link href="/" className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-bold text-muted hover:bg-white/5 hover:text-white"><ArrowLeft size={20} />Back to Rhythm</Link>
      </div>
    </aside>
  );
}

/** Tiêu đề của mục đang xem (lấy từ ADMIN_NAV) + đường quay lại hone trên màn hình hẹp. */
export function AdminTitle() {
  const path = usePathname();
  const item = ADMIN_NAV.find((n) => active(path, n.href));
  return (
    <header className="flex items-center justify-between gap-4 border-b border-white/10 px-6 py-4 md:px-8">
      <h1 className="text-2xl font-bold">{item?.label ?? "Admin"}</h1>
      <Link href="/" className="text-sm font-bold text-muted hover:text-white md:hidden">Back to Rhythm</Link>
    </header>
  );
}
