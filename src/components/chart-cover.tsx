import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import LogoMark from "@/components/logo-mark";
import { CHART_COLORS, chartHeading, regionName, type Chart } from "@/use-cases/charts";

/** Ảnh bìa bảng xếp hạng vẽ bằng CSS; cỡ chữ theo bề rộng bìa (cqw) nên dùng được ở mọi kích thước. */
export default function ChartCover({ chart, className = "" }: { chart: Chart; className?: string }) {
  const c = CHART_COLORS[chart.color];
  const region = regionName(chart.region);
  const weekly = chart.period === "week";
  return (
    <span aria-hidden className={`@container relative flex aspect-square flex-col overflow-hidden rounded text-left text-white ${className}`}
      style={{ background: weekly ? c.solid : `linear-gradient(180deg, ${c.from} 0%, ${c.to} 75%)` }}>
      <LogoMark className={`!absolute left-[4cqw] top-[4cqw] size-[10cqw] ${weekly ? "" : "opacity-60"}`} />
      {weekly ? (
        <>
          <span className="block px-[6cqw] pt-[18cqw] text-[15cqw] leading-[1.1] font-black">
            {chartHeading(chart.period).split(" ").map((w) => <span key={w} className="block">{w}</span>)}
            <span className="block text-white/70">{region}</span>
          </span>
          <span className="mt-auto flex items-center">
            <span className="flex size-[16cqw] items-center justify-center bg-white text-[11cqw]" style={{ color: c.solid }}><ArrowUpRight weight="bold" /></span>
            <span className="flex-1 text-center text-[6.5cqw] font-bold">Weekly Music Charts</span>
          </span>
        </>
      ) : (
        <span className="flex flex-col items-center pt-[25cqw]">
          <span className="text-[14cqw] leading-none font-black">{chartHeading(chart.period)}</span>
          <span className="mt-[10cqw] h-px w-[50cqw] bg-white/35" />
          <span className="mt-[10cqw] text-[5.5cqw] font-bold tracking-[0.2em] uppercase">{region}</span>
        </span>
      )}
    </span>
  );
}
