import { niceMax, polyline, scalePoints, yTicks } from "@/use-cases/analytics/chart-scale";
import { bucketLabel, type Bucket } from "@/use-cases/stats-range";

export type ChartPoint = { bucket: string; value: number };

const W = 640, H = 200, PAD = { l: 44, r: 12, t: 12, b: 28 };

/** Biểu đồ đường SVG tự viết (không thư viện). Có bảng số ẩn cho trình đọc màn hình; hover vào điểm thấy giá trị. */
export default function AdminLineChart({ points, bucket, label }: { points: ChartPoint[]; bucket: Bucket; label: string }) {
  const values = points.map((p) => p.value);
  const top = niceMax(Math.max(0, ...values));
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const pts = scalePoints(values, iw, ih, top).map((p) => ({ x: p.x + PAD.l, y: p.y + PAD.t }));
  const ticks = yTicks(top);
  const at = (i: number) => bucketLabel(points[i].bucket, bucket);
  const labelIdx = points.length <= 1 ? [0] : [0, Math.floor((points.length - 1) / 2), points.length - 1];
  const total = values.reduce((s, v) => s + v, 0);

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: ${total.toLocaleString("en-US")} in total over ${points.length} ${bucket === "day" ? "days" : "weeks"}`} className="h-auto w-full">
        {ticks.map((t) => {
          const y = PAD.t + ih - (t / top) * ih;
          return (
            <g key={t}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y} y2={y} stroke="#ffffff" strokeOpacity={t === 0 ? 0.3 : 0.1} />
              <text x={PAD.l - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#b3b3b3">{t.toLocaleString("en-US")}</text>
            </g>
          );
        })}
        {pts.length > 1 && <polygon points={`${pts[0].x},${PAD.t + ih} ${polyline(pts)} ${pts[pts.length - 1].x},${PAD.t + ih}`} fill="#1ed760" fillOpacity={0.12} />}
        {pts.length > 1 && <polyline points={polyline(pts)} fill="none" stroke="#1ed760" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
        {pts.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={points.length > 45 ? 1.5 : 3} fill="#1ed760"><title>{`${at(i)}: ${values[i].toLocaleString("en-US")}`}</title></circle>
        ))}
        {labelIdx.map((i) => pts[i] && <text key={i} x={pts[i].x} y={H - 8} textAnchor={i === 0 && points.length > 1 ? "start" : i === points.length - 1 && points.length > 1 ? "end" : "middle"} fontSize="11" fill="#b3b3b3">{at(i)}</text>)}
      </svg>
      <figcaption className="sr-only">
        <table><caption>{label}</caption><thead><tr><th>{bucket === "day" ? "Day" : "Week"}</th><th>Count</th></tr></thead>
          <tbody>{points.map((p, i) => <tr key={i}><td>{at(i)}</td><td>{p.value}</td></tr>)}</tbody></table>
      </figcaption>
    </figure>
  );
}
