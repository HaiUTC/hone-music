import Link from "next/link";
import type { TopKind, TopRow } from "@/use-cases/analytics/get-overview";

/** Bảng xếp hạng (bài / nghệ sĩ / playlist). Mỗi dòng dẫn tới trang chi tiết có biểu đồ. */
export default function AdminTopTable({ title, kind, rows }: { title: string; kind: TopKind; rows: TopRow[] }) {
  return (
    <section aria-label={title} className="rounded-lg bg-elevated p-4">
      <h3 className="mb-3 font-bold">{title}</h3>
      {rows.length === 0 ? <p className="text-sm text-muted">Nothing yet in this period.</p> : (
        <table className="w-full text-left text-sm">
          <thead className="text-muted"><tr><th className="pb-2 font-normal">Name</th><th className="pb-2 text-right font-normal">Plays</th><th className="pb-2 text-right font-normal">Listeners</th><th className="pb-2 text-right font-normal">Shares</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-white/5 hover:bg-white/5">
                <td className="max-w-0 py-2 pr-3">
                  <Link href={`/admin/analytics/${kind}/${r.id}`} className="block truncate font-bold hover:underline">{r.name}</Link>
                  {r.sub && <span className="block truncate text-xs text-muted">{r.sub}</span>}
                </td>
                <td className="text-right tabular-nums">{r.plays.toLocaleString("en-US")}</td>
                <td className="text-right tabular-nums">{r.listeners.toLocaleString("en-US")}</td>
                <td className="text-right tabular-nums">{r.shares.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
