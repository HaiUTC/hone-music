/** Featured Charts: loại bảng, tên, mô tả, màu bìa. Thuần logic (không đụng DB). */
export type ChartPeriod = "day" | "week";
export type ChartRegion = "global" | "vn";
export const CHART_COLORS = {
  purple: { label: "Purple", solid: "#6f3b8f", from: "#8a55a8", to: "#3b1f52" },
  blue: { label: "Blue", solid: "#6299ee", from: "#5b8fe0", to: "#23408f" },
  teal: { label: "Teal", solid: "#2f7d72", from: "#3f8074", to: "#213062" },
  red: { label: "Red", solid: "#dc3c42", from: "#e47a42", to: "#dc3c42" },
} as const;
export type ChartColor = keyof typeof CHART_COLORS;
export type Chart = { period: ChartPeriod; region: ChartRegion; color: ChartColor };

/** Bốn bảng có thể bật, theo thứ tự hiện ở trang chủ; `color` = màu mặc định. */
export const CHART_KINDS: readonly Chart[] = [
  { period: "week", region: "global", color: "purple" },
  { period: "week", region: "vn", color: "blue" },
  { period: "day", region: "global", color: "teal" },
  { period: "day", region: "vn", color: "red" },
];

type Kind = Pick<Chart, "period" | "region">;
export const chartSlug = (c: Kind) => `${c.period}-${c.region}`;
export const regionName = (region: ChartRegion) => (region === "vn" ? "Vietnam" : "Global");
export const chartHeading = (period: ChartPeriod) => (period === "week" ? "Top Songs" : "Top 50");
export const chartName = (c: Kind) => `${chartHeading(c.period)} ${regionName(c.region)}`;
export const chartDescription = (c: Kind) =>
  `Your ${c.period === "week" ? "weekly" : "daily"} update of the most played tracks right now - ${regionName(c.region)}.`;

export const findKind = (slug: string) => CHART_KINDS.find((k) => chartSlug(k) === slug) ?? null;
export const isChartColor = (v: unknown): v is ChartColor => typeof v === "string" && Object.hasOwn(CHART_COLORS, v);

/** Hàng DB → danh sách bảng đã bật, theo thứ tự của CHART_KINDS; màu lạ → màu mặc định. */
export function orderCharts(rows: readonly { period: string; region: string; color: string }[]): Chart[] {
  return CHART_KINDS.flatMap((k) => {
    const row = rows.find((r) => r.period === k.period && r.region === k.region);
    return row ? [{ period: k.period, region: k.region, color: isChartColor(row.color) ? row.color : k.color }] : [];
  });
}
