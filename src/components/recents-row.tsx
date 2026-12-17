"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle, Heart } from "@phosphor-icons/react/dist/ssr";
import Cover from "@/components/cover";
import { recentSubtitle, type RecentItem } from "@/use-cases/recents";

const liked = <span className="flex size-full items-center justify-center rounded bg-gradient-to-br from-[#450af5] to-[#8e8ee5]"><Heart weight="fill" className="size-2/5" /></span>;

/** Ảnh thẻ: có bài mới thêm → xếp chồng ảnh các bài, kèm ảnh nhỏ của playlist ở góc; không thì một ảnh (nghệ sĩ: tròn). */
function Art({ item }: { item: RecentItem }) {
  if (!item.added) {
    if (item.kind === "liked") return <span className="block aspect-square w-full">{liked}</span>;
    return <Cover src={item.image} round={item.kind === "artist"} person={item.kind === "artist"} className="w-full shadow-lg shadow-black/50" />;
  }
  const [first, second] = item.covers;
  return (
    <span className="relative block aspect-square w-full">
      {item.covers.length > 1 && <Cover src={second} className="absolute top-[6%] right-0 w-[72%] opacity-70" />}
      <Cover src={first} className="absolute top-0 right-[7%] w-[82%] shadow-lg shadow-black/50" />
      <span className="absolute bottom-0 left-0 block aspect-square w-2/5 shadow-lg shadow-black/60">
        {item.kind === "liked" ? liked : <Cover src={item.image ?? first} className="w-full" />}
      </span>
    </span>
  );
}

/** Hàng "Recents": mặc định một hàng, "Show all" hiện hết. */
export default function RecentsRow({ items }: { items: RecentItem[] }) {
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  return (
    <section className="mt-8">
      <div className="mb-1 flex items-end justify-between px-2">
        <h2 className="text-2xl font-bold">Recents</h2>
        {items.length > 4 && <button onClick={() => setAll(!all)} className="px-2 text-sm font-bold text-muted hover:text-white hover:underline">{all ? "Show less" : "Show all"}</button>}
      </div>
      <div className={all ? "grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]" : "flex snap-x overflow-x-auto md:grid md:auto-rows-[0] md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] md:grid-rows-1 md:overflow-hidden"}>
        {items.map((item) => (
          <Link key={item.key} href={item.href} className="w-40 shrink-0 snap-start rounded-md p-3 hover:bg-elevated md:w-auto md:shrink">
            <Art item={item} />
            <p className="mt-3 truncate font-bold">{item.title}</p>
            <p className="mt-1 flex items-center gap-1 truncate text-sm text-muted">
              {(item.added > 0 || item.saved) && <CheckCircle weight="fill" size={16} className="shrink-0 text-brand" />}
              {recentSubtitle(item)}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
