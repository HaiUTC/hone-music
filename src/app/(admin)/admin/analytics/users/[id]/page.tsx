import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { TableSkeleton } from "@/components/skeleton";
import { supabaseServer } from "@/infra/supabase/server";
import { getUserListening, LISTENING_DAYS, LISTENING_LIMIT } from "@/use-cases/analytics/get-user-listening";
import { STATS_TZ } from "@/use-cases/stats-range";

export const metadata = { title: "Listening history" };
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: STATS_TZ, month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

async function History({ params }: { params: PageProps<"/admin/analytics/users/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const h = await getUserListening(await supabaseServer(), id); // ghi một dòng admin_audit (trong RPC) — chỉ khi người đó tồn tại
  if (!h) notFound();
  return (
    <div className="space-y-4">
      <div>
        <Link href="/admin/users" className="text-sm font-bold text-muted hover:text-white">← Users</Link>
        <h2 className="mt-3 text-3xl font-extrabold">{h.user.name}</h2>
        <p className="text-muted">{h.user.email}</p>
      </div>
      <p role="note" className="rounded-lg border border-yellow-400/30 bg-yellow-400/10 px-4 py-3 text-sm text-yellow-200">This view is logged. Every time an admin opens someone’s listening history, it is recorded with the admin’s name and the time.</p>
      <p className="text-sm text-muted">{h.total.toLocaleString("en-US")} sessions in the last {LISTENING_DAYS} days{h.total > LISTENING_LIMIT ? ` — showing the latest ${LISTENING_LIMIT}` : ""}. Times are UTC.</p>
      {h.rows.length === 0 ? <p className="py-6 text-muted">No listening in this period.</p> : (
        <table className="w-full max-w-4xl text-left text-sm">
          <thead className="border-b border-white/10 text-muted"><tr><th className="py-2 font-normal">When</th><th className="font-normal">Song</th><th className="font-normal">Listened</th><th className="font-normal">Result</th><th className="font-normal">From</th></tr></thead>
          <tbody>
            {h.rows.map((r, i) => (
              <tr key={`${r.trackId}-${r.playedAt}-${i}`} className="border-b border-white/5">
                <td className="py-2 text-muted tabular-nums">{when(r.playedAt)}</td>
                <td><Link href={`/admin/analytics/track/${r.trackId}`} className="font-bold hover:underline">{r.title}</Link></td>
                <td className="tabular-nums">{mmss(r.playedMs)}</td>
                <td className="text-muted">{r.completed ? "Finished" : r.counted ? "Counted" : "Skipped"}</td>
                <td className="text-muted">{r.source ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default function UserListeningPage(props: PageProps<"/admin/analytics/users/[id]">) {
  return <Suspense fallback={<TableSkeleton />}><History params={props.params} /></Suspense>;
}
