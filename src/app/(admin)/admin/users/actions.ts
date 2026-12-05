"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/infra/supabase/server";
import { requireAdmin } from "@/use-cases/require-admin";

type Result = { error?: string };

export async function setUserRole(userId: string, role: string): Promise<Result> {
  if (role !== "user" && role !== "admin") return { error: "Invalid role" };
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (userId === admin.user.id) return { error: "You can't change your own role" };
  const { data, error } = await admin.sb.from("profiles").update({ role }).eq("id", userId).select("id");
  if (error || !data?.length) return { error: "Couldn't change the role" };
  revalidatePath("/admin/users");
  return {};
}

/** Xoá tài khoản (auth.users) → profile, playlist do họ sở hữu, likes… xoá theo (cascade). */
export async function deleteUser(userId: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Admins only" };
  if (userId === admin.user.id) return { error: "You can't delete your own account here" };
  const { error } = await supabaseAdmin().auth.admin.deleteUser(userId);
  if (error) return { error: "Couldn't delete the user" };
  revalidatePath("/admin/users");
  return {};
}
