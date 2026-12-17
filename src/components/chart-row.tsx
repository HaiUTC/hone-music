import Link from "next/link";
import ChartCover from "@/components/chart-cover";
import { chartDescription, chartName, chartSlug, type Chart } from "@/use-cases/charts";

const card = "w-40 shrink-0 snap-start rounded-md p-3 text-left hover:bg-elevated md:w-auto md:shrink";

/** Hàng "Featured Charts". `onOpen` (trang của khách): bấm → mở đăng nhập thay vì đi thẳng tới bảng. */
export default function ChartRow({ charts, onOpen }: { charts: Chart[]; onOpen?: (path: string) => void }) {
  if (!charts.length) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-1 px-2 text-2xl font-bold">Featured Charts</h2>
      <div className="flex snap-x overflow-x-auto md:grid md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
        {charts.map((c) => {
          const href = `/chart/${chartSlug(c)}`;
          const body = (
            <>
              <ChartCover chart={c} className="w-full shadow-lg shadow-black/50" />
              <span className="sr-only">{chartName(c)}</span>
              <span className="mt-3 line-clamp-2 text-sm text-muted">{chartDescription(c)}</span>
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
