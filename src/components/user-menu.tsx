import { connection } from "next/server";
import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import Avatar from "@/components/avatar";
import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";

export default async function UserMenu() {
  await connection(); // supabase dùng Date.now() → chỉ chạy lúc có request thật
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  const [{ data: me }, { data: pub }] = user
    ? await Promise.all([sb.from("profiles").select("role").eq("id", user.id).single(), sb.from("public_profiles").select("display_name,avatar_key,is_hone").eq("id", user.id).maybeSingle()])
    : [{ data: null }, { data: null }];
  return (
    <details className="relative">
      <summary className="flex size-12 cursor-pointer list-none items-center justify-center rounded-full bg-elevated hover:scale-105 [&::-webkit-details-marker]:hidden">
        <Avatar src={mediaUrl(pub?.avatar_key)} name={pub?.display_name ?? user?.email ?? "?"} size={32} hone={!!pub?.is_hone} />
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-56 rounded-md bg-hover p-1 text-sm shadow-xl">
        <p className="truncate px-3 py-2 text-muted">{user?.email}</p>
        {user && <Link href={`/user/${user.id}`} className="block rounded-sm px-3 py-2 hover:bg-white/10">Profile</Link>}
        {user && <Link href="/premium" className="block rounded-sm px-3 py-2 hover:bg-white/10">Premium</Link>}
        {me?.role === "admin" && <Link href="/admin/users" className="block rounded-sm px-3 py-2 hover:bg-white/10">Admin</Link>}
        <form action={signOut}>
          <button className="w-full rounded-sm px-3 py-2 text-left hover:bg-white/10">Log out</button>
        </form>
      </div>
    </details>
  );
}
