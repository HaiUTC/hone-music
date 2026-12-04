import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import AdminNav from "@/components/admin-nav";
import { requireAdmin } from "@/use-cases/require-admin";

async function Gate({ children }: { children: React.ReactNode }) {
  await connection();
  if (!(await requireAdmin())) redirect("/");
  return children;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="p-6">
      <h1 className="mb-4 text-3xl font-bold">Admin</h1>
      <Suspense><AdminNav /></Suspense>
      <Suspense fallback={<p className="text-muted">Loading…</p>}><Gate>{children}</Gate></Suspense>
    </div>
  );
}
