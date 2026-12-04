"use client";

import Cover from "@/components/cover";
import { useGuestAuth } from "@/components/guest-shell";
import type { GuestCard } from "@/use-cases/list-guest-home";

/** Hàng card cho khách: bấm vào card → mở đăng nhập, đăng nhập xong quay lại đúng trang đó. */
export default function GuestCardRow({ title, items, round }: { title: string; items: GuestCard[]; round?: boolean }) {
  const open = useGuestAuth();
  if (!items.length) return null;
  return (
    <section className="mt-8 first:mt-0">
      <h2 className="mb-1 px-2 text-2xl font-bold">{title}</h2>
      <div className="grid auto-rows-[0] grid-cols-[repeat(auto-fill,minmax(180px,1fr))] grid-rows-1 overflow-hidden">
        {items.map((c) => (
          <button key={c.id} onClick={() => open("login", c.next)} className="rounded-md p-3 text-left hover:bg-elevated">
            <Cover src={c.image} round={round} person={round} className="w-full shadow-lg shadow-black/50" />
            <p className="mt-3 truncate font-bold">{c.title}</p>
            <p className="mt-1 line-clamp-2 text-sm text-muted">{c.subtitle}</p>
          </button>
        ))}
      </div>
    </section>
  );
}
