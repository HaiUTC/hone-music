import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import AdminPreviewBar from "@/components/admin-preview-bar";
import { AdminSidebar, AdminTitle } from "@/components/admin-sidebar";
import { TableSkeleton } from "@/components/skeleton";
import Toaster from "@/components/toaster";
import { requireAdmin } from "@/use-cases/require-admin";

async function Gate({ children }: { children: React.ReactNode }) {
  await connection();
  if (!(await requireAdmin())) redirect("/");
  return children;
}

export const metadata = { title: "Admin", robots: { index: false, follow: false } };

/**
 * Khu quản trị có khung RIÊNG (route group `(admin)`): chỉ có thanh bên admin, tiêu đề và vùng nội dung — không có tìm kiếm, thư viện,
 * panel hay player của người dùng. URL vẫn là /admin/*. Quyền: proxy.ts chặn người không phải admin; `Gate` kiểm lại ở server.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col bg-panel md:flex-row">
      <Suspense><AdminSidebar /></Suspense>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Suspense><AdminTitle /></Suspense>
        <main className="min-h-0 flex-1 overflow-y-auto p-6 md:p-8">
          <Suspense fallback={<TableSkeleton />}><Gate>{children}</Gate></Suspense>
        </main>
        <AdminPreviewBar />
      </div>
      <Toaster />
    </div>
  );
}
