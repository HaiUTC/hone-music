"use server";

import { revalidatePath } from "next/cache";
import { supabaseService } from "@/infra/supabase/service";
import { isInviteCode } from "@/use-cases/get-invite";
import { acceptBlend, createBlendInvite, revokeBlendInvite } from "@/use-cases/recommend/blend";
import { BLEND_MESSAGES } from "@/use-cases/recommend/blend-rules";
import { queueAi } from "@/use-cases/recommend/queue-ai";
import { premiumGate } from "@/use-cases/require-premium";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Out = { code?: string; playlistId?: string; error?: string };
const denied = (status: number) => (status === 401 ? "Please sign in" : "Blend is for Premium members");

/** "Blend" trên hồ sơ người khác (Premium): tạo / dùng lại lời mời gửi ĐÚNG người đó, trả mã để dựng link. `inviterId` luôn là người đang đăng nhập. */
export async function startBlend(targetId: string): Promise<Out> {
  const gate = await premiumGate();
  if (!gate.ok) return { error: denied(gate.status) };
  if (!UUID.test(targetId)) return { error: BLEND_MESSAGES.no_user };
  const r = await createBlendInvite(supabaseService(), { inviterId: gate.user.id, targetId });
  if ("error" in r) return { error: r.error, ...(r.playlistId ? { playlistId: r.playlistId } : {}) };
  return { code: r.code };
}

/** Người nhận bấm "Accept" ở /blend/<code> (Premium): trộn gu hai người thành playlist chung. `userId` lấy từ phiên đăng nhập. */
export async function acceptBlendInvite(code: string): Promise<Out> {
  const gate = await premiumGate();
  if (!gate.ok) return { error: denied(gate.status) };
  if (!isInviteCode(code)) return { error: BLEND_MESSAGES.invalid };
  const r = await acceptBlend(supabaseService(), { code, userId: gate.user.id, model: queueAi().model });
  if ("error" in r) return { error: r.error, ...(r.playlistId ? { playlistId: r.playlistId } : {}) };
  revalidatePath("/", "layout"); // sidebar hiện playlist mới
  return { playlistId: r.playlistId };
}

/** Người mời thu hồi lời mời đang chờ gửi cho `targetId` (nút "Cancel invite"). `inviterId` luôn là người đang đăng nhập. */
export async function cancelBlendInvite(targetId: string): Promise<{ error?: string }> {
  const gate = await premiumGate();
  if (!gate.ok) return { error: denied(gate.status) };
  if (!UUID.test(targetId)) return { error: BLEND_MESSAGES.no_user };
  const r = await revokeBlendInvite(supabaseService(), { inviterId: gate.user.id, targetId });
  return "error" in r ? { error: r.error } : {};
}
