"use client";

import { topDayPart, type DayPart } from "@/use-cases/analytics/wrapped-format";

const HINT: Record<DayPart, string> = { Morning: "5am – noon", Afternoon: "noon – 6pm", Evening: "6pm – 10pm", Night: "10pm – 5am" };

/** Khung giờ hay nghe nhất. Dữ liệu là giờ UTC; quy ra giờ máy của người xem ở trình duyệt (server không biết múi giờ). */
export default function WrappedDayPart({ hoursUtc }: { hoursUtc: number[] }) {
  const part = topDayPart(hoursUtc, -new Date().getTimezoneOffset());
  return (
    <div className="rounded-lg bg-elevated p-4">
      <p className="text-sm text-muted">You listen most in the</p>
      <p suppressHydrationWarning className="mt-1 text-2xl font-extrabold">{part ?? "—"}</p>
      <p suppressHydrationWarning className="text-xs text-muted">{part ? HINT[part] : ""}</p>
    </div>
  );
}
