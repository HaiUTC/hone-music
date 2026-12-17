import Link from "next/link";
import { RadioCover } from "@/components/radio-art";
import { radioName, withLine, type RadioCard } from "@/use-cases/radios";

const card = "w-40 shrink-0 snap-start rounded-md p-3 text-left hover:bg-elevated md:w-auto md:shrink";

/** Hàng "Popular radio". `onOpen` (trang của khách): bấm → mở đăng nhập thay vì đi thẳng tới radio. */
export default function RadioRow({ radios, onOpen }: { radios: RadioCard[]; onOpen?: (path: string) => void }) {
  if (!radios.length) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-1 px-2 text-2xl font-bold">Popular radio</h2>
      <div className="flex snap-x overflow-x-auto md:grid md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
        {radios.map((r) => {
          const href = `/radio/${r.artistId}`;
          const body = (
            <>
              <RadioCover radio={r} className="w-full shadow-lg shadow-black/50" />
              <span className="sr-only">{radioName(r.name)}</span>
              <span className="mt-3 line-clamp-2 text-sm text-muted">{withLine(r.others) || radioName(r.name)}</span>
            </>
          );
          return onOpen
            ? <button key={href} onClick={() => onOpen(href)} className={card}>{body}</button>
            : <Link key={href} href={href} className={card}>{body}</Link>;
        })}
      </div>
    </section>
  );
}
