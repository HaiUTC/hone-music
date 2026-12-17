"use client";

import ChartRow from "@/components/chart-row";
import { useGuestAuth } from "@/components/guest-shell";
import type { Chart } from "@/use-cases/charts";

export default function GuestChartRow({ charts }: { charts: Chart[] }) {
  const open = useGuestAuth();
  return <ChartRow charts={charts} onOpen={(path) => open("login", path)} />;
}
