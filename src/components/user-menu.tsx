import { connection } from "next/server";
import { signOut } from "@/app/(auth)/actions";
import { supabaseServer } from "@/infra/supabase/server";

export default async function UserMenu() {
  await connection(); // supabase dùng Date.now() → chỉ chạy lúc có request thật
  const { data: { user } } = await (await supabaseServer()).auth.getUser();
  const initial = (user?.email ?? "?")[0].toUpperCase();
  return (
    <details className="relative">
      <summary className="flex size-12 cursor-pointer list-none items-center justify-center rounded-full bg-elevated hover:scale-105 [&::-webkit-details-marker]:hidden">
        <span className="flex size-8 items-center justify-center rounded-full bg-brand text-sm font-bold text-black">{initial}</span>
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-56 rounded-md bg-hover p-1 text-sm shadow-xl">
        <p className="truncate px-3 py-2 text-muted">{user?.email}</p>
        <form action={signOut}>
          <button className="w-full rounded-sm px-3 py-2 text-left hover:bg-white/10">Log out</button>
        </form>
      </div>
    </details>
  );
}
