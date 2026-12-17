"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChartLineUp, X } from "@phosphor-icons/react/dist/ssr";
import { saveChart } from "@/app/(admin)/admin/playlists/actions";
import ChartCover from "@/components/chart-cover";
import { useDismiss } from "@/hooks/use-dismiss";
import { supabaseBrowser } from "@/infra/supabase/browser";
import { toast } from "@/stores/toast-store";
import { CHART_COLORS, CHART_KINDS, chartName, chartSlug, type Chart, type ChartColor } from "@/use-cases/charts";
import { listCharts } from "@/use-cases/list-charts";

/** Hộp thoại "Chart" (admin): chọn một trong 4 bảng xếp hạng + màu bìa → bật bảng rồi mở nó. Danh sách bài tự tính theo lượt nghe. */
export default function ChartModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [created, setCreated] = useState<Chart[]>([]);
  const [slug, setSlug] = useState(chartSlug(CHART_KINDS[0]));
  const [color, setColor] = useState<ChartColor | null>(null); // null = chưa chọn → màu đang lưu / mặc định
  const [error, setError] = useState("");
  const [saving, start] = useTransition();
  const card = useRef<HTMLDivElement>(null);
  useDismiss(card, !saving, onClose);
  useEffect(() => { void listCharts(supabaseBrowser()).then(setCreated); }, []);

  const saved = (s: string) => created.find((c) => chartSlug(c) === s);
  const kind = CHART_KINDS.find((k) => chartSlug(k) === slug)!;
  const chosen = color ?? saved(slug)?.color ?? kind.color;

  const save = () => start(async () => {
    setError("");
    const res = await saveChart(kind.period, kind.region, chosen);
    if (res.error) return setError(res.error);
    toast(`${saved(slug) ? "Updated" : "Created"} ${chartName(kind)}`);
    onClose();
    router.push(`/chart/${slug}`);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div ref={card} role="dialog" aria-label="Chart" className="max-h-full w-full max-w-[524px] overflow-y-auto rounded-lg bg-[#282828] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-2xl font-bold"><ChartLineUp size={24} weight="bold" className="text-brand" />Chart</h2>
          <button aria-label="Close" disabled={saving} onClick={onClose} className="text-muted hover:text-white disabled:opacity-50"><X size={24} /></button>
        </div>
        <p className="mb-3 text-sm text-muted">Songs are ranked by plays automatically. The chart shows on Home under Featured Charts.</p>
        <div className="grid grid-cols-2 gap-3">
          {CHART_KINDS.map((k) => {
            const s = chartSlug(k);
            return (
              <button key={s} type="button" aria-pressed={s === slug} disabled={saving} onClick={() => { setSlug(s); setColor(null); }}
                className={`rounded-md p-1.5 text-left ${s === slug ? "bg-white/15 ring-2 ring-brand" : "hover:bg-white/10"}`}>
                <ChartCover chart={{ ...k, color: s === slug ? chosen : saved(s)?.color ?? k.color }} className="w-full" />
                <span className="mt-1.5 block truncate text-sm">{chartName(k)}{saved(s) && <span className="text-muted"> · Created</span>}</span>
              </button>
            );
          })}
        </div>
        {kind.region === "vn" && <p className="mt-3 text-sm text-muted">Vietnam charts only include artists whose nationality is Vietnam (Admin → Artists).</p>}
        <div className="mt-5 flex items-center justify-between gap-4">
          <label className="flex items-center gap-2 text-sm text-muted">
            Color
            <select value={chosen} onChange={(e) => setColor(e.target.value as ChartColor)} disabled={saving} className="rounded bg-white/10 px-2 py-1 text-white outline-none">
              {Object.entries(CHART_COLORS).map(([key, c]) => <option key={key} value={key} className="bg-[#282828]">{c.label}</option>)}
            </select>
          </label>
          <button onClick={save} disabled={saving} className="rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105 disabled:opacity-50 disabled:hover:scale-100">
            {saving ? "Saving…" : saved(slug) ? "Save and open" : "Create chart"}
          </button>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
      </div>
    </div>
  );
}
