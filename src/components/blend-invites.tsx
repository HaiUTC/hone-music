import Link from "next/link";
import { Shuffle } from "@phosphor-icons/react/dist/ssr";
import { supabaseServer } from "@/infra/supabase/server";
import { listPendingBlendInvites } from "@/use-cases/recommend/list-blend-invites";

/** Home: "X invited you to a Blend" cho người nhận (chỉ hiện khi có lời mời đang chờ). Gọi sau `await connection()` (dùng giờ hiện tại + phiên). */
export default async function BlendInvites() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const invites = await listPendingBlendInvites(sb, user.id);
  if (!invites.length) return null;
  return (
    <section aria-label="Blend invitations" className="mt-6 space-y-2">
      {invites.map((i) => (
        <Link key={i.code} href={`/blend/${i.code}`} className="flex items-center gap-4 rounded-lg bg-gradient-to-r from-brand/25 to-elevated px-4 py-3 hover:from-brand/35">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-md bg-white/10"><Shuffle size={22} weight="bold" /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold">{i.inviterName} invited you to a Blend</span>
            <span className="block text-sm text-muted">A playlist made from both of your favorite songs</span>
          </span>
          <span className="shrink-0 rounded-full bg-white px-4 py-1.5 text-sm font-bold text-black">View</span>
        </Link>
      ))}
    </section>
  );
}
