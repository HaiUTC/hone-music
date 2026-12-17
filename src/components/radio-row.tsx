import Link from "next/link";
import { RadioCover } from "@/components/radio-art";
import RowHeader, { GRID, ONE_ROW } from "@/components/row-header";
import { radioName, withLine, type RadioCard } from "@/use-cases/radios";

const card = "w-40 shrink-0 snap-start rounded-md p-3 text-left hover:bg-elevated md:w-auto md:shrink";

/** Hàng "Popular radio" (một dòng; `all` = hiện hết). `onOpen` (trang của khách): bấm → mở đăng nhập thay vì đi thẳng tới radio. */
export default function RadioRow({ radios, onOpen, all }: { radios: RadioCard[]; onOpen?: (path: string) => void; all?: boolean }) {
  if (!radios.length) return null;
  return (
    <section className="mt-8">
      <RowHeader title="Popular radio" href={all || onOpen ? undefined : "/show/radios"} onShowAll={onOpen && (() => onOpen("/show/radios"))} />
      <div className={all ? GRID : ONE_ROW}>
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
