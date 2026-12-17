"use client";

import ChartRow from "@/components/chart-row";
import { useGuestAuth } from "@/components/guest-shell";

export default function GuestChartRow() {
  const open = useGuestAuth();
  return <ChartRow onOpen={(path) => open("login", path)} />;
}
