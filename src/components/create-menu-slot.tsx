import { connection } from "next/server";
import CreateMenu from "@/components/create-menu";
import { requireAdmin } from "@/use-cases/require-admin";

/** Nút Create kèm quyền của người đang đăng nhập: admin có thêm mục Chart (quyền thật vẫn kiểm ở server action). Bọc trong Suspense. */
export default async function CreateMenuSlot() {
  await connection();
  return <CreateMenu isAdmin={!!(await requireAdmin())} />;
}
