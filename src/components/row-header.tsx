import Link from "next/link";
import type { ReactNode } from "react";

/** Hàng card một dòng (máy tính: phần dư bị ẩn; điện thoại: vuốt ngang). */
export const ONE_ROW = "flex snap-x overflow-x-auto md:grid md:auto-rows-[0] md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] md:grid-rows-1 md:overflow-hidden";
/** Lưới hiện hết (trang "Show all"). */
export const GRID = "grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]";
/** Số thẻ tối đa ở trang "Show all" (trừ Artists: hiện hết). */
export const SHOW_ALL_MAX = 20;

const link = "px-2 text-sm font-bold text-muted hover:text-white hover:underline";

/** Tiêu đề hàng + "Show all": `href` mở trang riêng; `onShowAll` cho trang của khách (mở đăng nhập). */
export default function RowHeader({ title, href, onShowAll, action }: { title: string; href?: string; onShowAll?: () => void; action?: ReactNode }) {
  return (
    <div className="mb-1 flex items-end justify-between px-2">
      <h2 className="text-2xl font-bold">{href ? <Link href={href} className="hover:underline">{title}</Link> : title}</h2>
      {href && <Link href={href} className={link}>Show all</Link>}
      {onShowAll && <button onClick={onShowAll} className={link}>Show all</button>}
      {action}
    </div>
  );
}
