"use server";

import { revalidatePath } from "next/cache";
import { adminErrorMessage } from "@/use-cases/analytics/admin-tools";
import { isUuid } from "@/use-cases/analytics/get-entity-stats";
import { requireAdmin } from "@/use-cases/require-admin";

type Result = { error?: string };

/** Gỡ một thành viên khỏi gia đình (trả lại chỗ). DB kiểm admin + ghi nhật ký. */
export async function removeFamilyMember(memberId: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(memberId)) return { error: "Invalid request" };
  const { error } = await admin.sb.rpc("admin_remove_family_member", { member: memberId });
  if (error) return { error: adminErrorMessage(error.message) };
  revalidatePath("/admin/subscribers");
  return {};
}

/** Thu hồi mọi link mời chưa dùng của một chủ gia đình. Trả số link đã thu hồi. */
export async function revokeFamilyInvites(ownerId: string): Promise<Result & { count?: number }> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (!isUuid(ownerId)) return { error: "Invalid request" };
  const { data, error } = await admin.sb.rpc("admin_revoke_family_invites", { fam_owner: ownerId });
  if (error) return { error: adminErrorMessage(error.message) };
  revalidatePath("/admin/subscribers");
  return { count: Number(data) || 0 };
}
