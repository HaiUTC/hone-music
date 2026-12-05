import Link from "next/link";
import type { ReactNode } from "react";
import Cover from "@/components/cover";
import LockedCard from "@/components/locked-card";

export type CardItem = { id: string; title: string; subtitle: string; href: string; image?: string | null; round?: boolean; /** Chỉ Premium: người Free thấy thẻ mờ + khoá thay vì link */ locked?: boolean };

/** Hàng card kiểu Spotify: chỉ hiện vừa một hàng, phần dư bị ẩn (wrap = hiện hết). */
export default function CardRow({ title, items, wrap, action }: { title: string; items: CardItem[]; wrap?: boolean; /** nút bên phải tiêu đề (vd. Show all) */ action?: ReactNode }) {
  if (!items.length) return null;
  return (
    <section className="mt-8">
      <div className="mb-1 flex items-end justify-between px-2">
        <h2 className="text-2xl font-bold hover:underline">{title}</h2>
        {action}
      </div>
      <div className={`grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] ${wrap ? "" : "auto-rows-[0] grid-rows-1 overflow-hidden"}`}>
        {items.map((c) => c.locked ? <LockedCard key={c.id} title={c.title} subtitle={c.subtitle} /> : (
          <Link key={c.id} href={c.href} className="rounded-md p-3 hover:bg-elevated">
            <Cover src={c.image} round={c.round} person={c.round} className="w-full shadow-lg shadow-black/50" />
            <p className="mt-3 truncate font-bold">{c.title}</p>
            <p className="mt-1 line-clamp-2 text-sm text-muted">{c.subtitle}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
