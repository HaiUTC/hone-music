import { supabaseServer } from "@/infra/supabase/server";
import { isInviteCode } from "@/use-cases/get-invite";
import { isPremium } from "@/use-cases/is-premium";
import { checkAccept, type BlendFail, type BlendRow } from "@/use-cases/recommend/blend-rules";

export type BlendInviteView =
  | { state: Extract<BlendFail, "invalid" | "self" | "expired" | "done">; playlistId: string | null; inviterName: string; targetName: string }
  | { state: "ready"; premium: boolean; inviterName: string; targetName: string };

/**
 * Trạng thái trang /blend/<code> cho người đang đăng nhập. RLS chỉ cho hai người trong blend đọc hàng → người lạ luôn thấy `invalid`
 * (không phân biệt "mã sai" với "mã của người khác"). Không tính toán gì nặng ở đây: chỉ đọc 1 hàng + tên.
 */
export async function getBlendInvite(code: string): Promise<BlendInviteView | null> {
  if (!isInviteCode(code)) return null;
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data: row } = await sb.from("blends").select("id,inviter_id,target_id,status,expires_at,playlist_id").eq("code", code).maybeSingle();
  if (!row) return { state: "invalid", playlistId: null, inviterName: "", targetName: "" };
  const r = row as BlendRow;
  const { data: people } = await sb.from("public_profiles").select("id,display_name").in("id", [r.inviter_id, r.target_id]);
  const nameOf = (id: string) => ((people ?? []).find((p) => p.id === id)?.display_name as string | undefined) ?? "Someone";
  const names = { inviterName: nameOf(r.inviter_id), targetName: nameOf(r.target_id) };
  const chk = checkAccept(r, user.id, new Date());
  if (!chk.ok) return { state: chk.code, playlistId: r.playlist_id, ...names };
  return { state: "ready", premium: await isPremium(sb), ...names };
}
