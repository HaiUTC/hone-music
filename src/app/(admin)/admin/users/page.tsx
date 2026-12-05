import { Suspense } from "react";
import { TableSkeleton } from "@/components/skeleton";
import { connection } from "next/server";
import UserRow from "@/components/admin-user-row";
import { supabaseServer } from "@/infra/supabase/server";
import { getUserPlans } from "@/use-cases/analytics/get-subscribers";

async function UsersTable() {
  await connection();
  const sb = await supabaseServer();
  const [{ data: { user } }, { data: users }, plans] = await Promise.all([
    sb.auth.getUser(),
    sb.from("profiles").select("id, display_name, email, role, created_at").order("created_at"),
    getUserPlans(sb).catch(() => null), // migration 0016 chưa chạy / lỗi đọc: cột Premium hiện "—" thay vì làm hỏng cả trang
  ]);
  return (
    <>
      <p className="mb-3 text-sm text-muted">{users?.length ?? 0} users</p>
      <table className="w-full max-w-4xl text-left text-sm">
        <thead className="border-b border-white/10 text-muted">
          <tr><th className="py-2 font-normal">Name</th><th className="font-normal">Email</th><th className="font-normal">Joined</th><th className="font-normal">Role</th><th className="font-normal">Premium</th><th /></tr>
        </thead>
        <tbody>{users?.map((u) => <UserRow key={u.id} u={u} isMe={u.id === user?.id} plan={plans ? plans[u.id] ?? { label: "Free", until: null } : null} />)}</tbody>
      </table>
    </>
  );
}

/** Suspense đặt ngay quanh phần đọc dữ liệu (Next yêu cầu khi điều hướng phía client, boundary ở layout cha là chưa đủ). */
export default function UsersPage() {
  return <Suspense fallback={<TableSkeleton />}><UsersTable /></Suspense>;
}
