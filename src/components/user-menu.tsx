import { connection } from "next/server";
import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import { supabaseServer } from "@/infra/supabase/server";

export default async function UserMenu() {
  await connection(); // supabase dùng Date.now() → chỉ chạy lúc có request thật
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  const initial = (user?.email ?? "?")[0].toUpperCase();
  const { data: me } = user ? await sb.from("profiles").select("role").eq("id", user.id).single() : { data: null };
  return (
    <details className="relative">
      <summary className="flex size-12 cursor-pointer list-none items-center justify-center rounded-full bg-elevated hover:scale-105 [&::-webkit-details-marker]:hidden">
        <span className="flex size-8 items-center justify-center rounded-full bg-brand text-sm font-bold text-black">{initial}</span>
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-56 rounded-md bg-hover p-1 text-sm shadow-xl">
        <p className="truncate px-3 py-2 text-muted">{user?.email}</p>
        {me?.role === "admin" && <Link href="/admin/users" className="block rounded-sm px-3 py-2 hover:bg-white/10">Admin</Link>}
        <form action={signOut}>
          <button className="w-full rounded-sm px-3 py-2 text-left hover:bg-white/10">Log out</button>
        </form>
      </div>
    </details>
  );
}
