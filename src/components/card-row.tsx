import Link from "next/link";
import type { ReactNode } from "react";
import Cover from "@/components/cover";
import LockedCard from "@/components/locked-card";
import RowHeader, { GRID, ONE_ROW } from "@/components/row-header";

export type CardItem = { id: string; title: string; subtitle: string; href: string; image?: string | null; round?: boolean; /** Chỉ Premium: người Free thấy thẻ mờ + khoá thay vì link */ locked?: boolean };

/** Hàng card kiểu Spotify: chỉ hiện vừa một hàng, phần dư bị ẩn (wrap = hiện hết). `showAll` = trang xem hết. */
export default function CardRow({ title, items, wrap, showAll, action }: { title: string; items: CardItem[]; wrap?: boolean; showAll?: string; /** nút riêng bên phải tiêu đề */ action?: ReactNode }) {
  if (!items.length) return null;
  return (
    <section className="mt-8">
      <RowHeader title={title} href={showAll} action={action} />
      <div className={wrap ? GRID : ONE_ROW}>
        {items.map((c) => c.locked ? <LockedCard key={c.id} title={c.title} subtitle={c.subtitle} /> : (
          <Link key={c.id} href={c.href} className="w-40 shrink-0 snap-start rounded-md p-3 hover:bg-elevated md:w-auto md:shrink">
            <Cover src={c.image} round={c.round} person={c.round} className="w-full shadow-lg shadow-black/50" />
            <p className="mt-3 truncate font-bold">{c.title}</p>
            <p className="mt-1 line-clamp-2 text-sm text-muted">{c.subtitle}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
