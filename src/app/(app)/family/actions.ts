"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/infra/supabase/server";
import { premiumPath } from "@/use-cases/billing-paths";
import { familyErrorMessage, parseFamilyError } from "@/use-cases/family-rules";
import { isInviteCode } from "@/use-cases/get-invite";

type Result = { error?: string };

const fail = (message: string | undefined): Result => {
  const known = parseFamilyError(message);
  return { error: known ? familyErrorMessage(known) : "Something went wrong. Please try again" };
};

/** Chủ gói Family tạo link mời (một lần, 7 ngày, tối đa 3 link đang chờ). Trả về mã để UI ghép `/family/<code>`. */
export async function createFamilyInvite(): Promise<Result & { code?: string }> {
  const { data, error } = await (await supabaseServer()).rpc("create_family_invite");
  if (error) return fail(error.message);
  revalidatePath("/user", "layout");
  return { code: data as string };
}

/** Chủ gỡ một thành viên (trả lại chỗ). RPC kiểm tra người gọi đúng là chủ. */
export async function removeFamilyMember(memberId: string): Promise<Result> {
  if (!isInviteCode(memberId)) return { error: "Invalid request" };
  const { error } = await (await supabaseServer()).rpc("remove_family_member", { member: memberId });
  if (error) return fail(error.message);
  revalidatePath("/user", "layout");
  return {};
}

/** Thành viên tự rời gia đình → mất Premium từ gói đó. */
export async function leaveFamily(): Promise<Result> {
  const { error } = await (await supabaseServer()).rpc("leave_family");
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return {};
}

/** Vào gia đình bằng link mời rồi mở tab Premium. Lỗi → quay lại trang mời kèm mã lỗi để hiện lý do. */
export async function joinFamily(code: string) {
  if (!isInviteCode(code)) redirect("/premium");
  const sb = await supabaseServer();
  const { error } = await sb.rpc("join_family", { invite_code: code });
  if (error) redirect(`/family/${code}?error=${parseFamilyError(error.message) ?? "invalid_invite"}`);
  revalidatePath("/", "layout");
  const { data: { user } } = await sb.auth.getUser();
  redirect(user ? premiumPath(user.id, { joined: "1" }) : "/premium?joined=1");
}
