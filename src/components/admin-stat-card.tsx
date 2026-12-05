import { formatDelta } from "@/use-cases/analytics/delta";
import type { Card } from "@/use-cases/analytics/get-overview";

/** Một ô số của trang Analytics: giá trị lớn + so với kỳ trước (xanh = tốt, đỏ = xấu; "Skips" giảm là tốt). */
export default function AdminStatCard({ card }: { card: Card }) {
  const d = card.delta;
  const good = d && (d.dir === "new" || (d.dir === "up" && card.goodWhen === "up") || (d.dir === "down" && card.goodWhen === "down"));
  const bad = d && ((d.dir === "up" && card.goodWhen === "down") || (d.dir === "down" && card.goodWhen === "up"));
  return (
    <div className="rounded-lg bg-elevated p-4">
      <p className="text-sm text-muted">{card.label}</p>
      <p className="mt-1 text-3xl font-extrabold tabular-nums">{card.value === null ? "—" : `${card.value.toLocaleString("en-US")}${card.unit ?? ""}`}</p>
      <p className={`mt-1 h-5 text-xs font-bold ${good ? "text-brand" : bad ? "text-red-400" : "text-muted"}`}>{d ? `${formatDelta(d)} vs previous` : ""}</p>
    </div>
  );
}
