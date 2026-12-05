// Luật gói Family dưới dạng hàm thuần — phản chiếu các RPC trong 0009b_family.sql (SQL mới là nơi cưỡng chế thật).
// Dùng cho UI (chỗ còn lại, thông báo lỗi) và để test luật không cần DB.

export const FAMILY_MAX_MEMBERS = 3; // chủ + 3 = 4 người
export const FAMILY_MAX_PENDING_INVITES = 3;
export const FAMILY_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type FamilyError =
  | "not_authenticated" | "family_plan_required" | "invite_limit" | "invalid_invite" | "invite_used" | "invite_expired"
  | "own_family" | "family_inactive" | "already_in_family" | "family_full" | "not_a_member";

const MESSAGES: Record<FamilyError, string> = {
  not_authenticated: "Log in to continue",
  family_plan_required: "You need an active Family plan to do this",
  invite_limit: "You already have 3 pending invite links. Use or wait for one to expire",
  invalid_invite: "This invite link isn't valid",
  invite_used: "This invite link has already been used",
  invite_expired: "This invite link has expired",
  own_family: "This is your own Family plan",
  family_inactive: "This Family plan is no longer active",
  already_in_family: "You're already in a Family plan. Leave it first to join another",
  family_full: "This Family plan is full",
  not_a_member: "That person isn't in this Family plan",
};

export const familyErrorMessage = (e: FamilyError) => MESSAGES[e];

/** Lỗi từ RPC (error.message của Supabase) → mã lỗi đã biết, không thì null */
export function parseFamilyError(message: string | null | undefined): FamilyError | null {
  const found = (Object.keys(MESSAGES) as FamilyError[]).find((k) => message?.includes(k));
  return found ?? null;
}

export const seatsLeft = (memberCount: number) => Math.max(0, FAMILY_MAX_MEMBERS - memberCount);

export type JoinInput = {
  invite: { ownerId: string; usedBy: string | null; expiresAt: string | number | Date };
  joinerId: string;
  now: number;
  ownerFamilyActive: boolean; // chủ còn gói family hợp lệ
  joinerAlreadyInFamily: boolean;
  memberCount: number; // số thành viên hiện tại của chủ (không tính chủ)
};

/** Cùng thứ tự kiểm tra với `join_family` trong SQL */
export function checkJoin(i: JoinInput): { ok: true } | { ok: false; error: FamilyError } {
  if (i.invite.usedBy) return { ok: false, error: "invite_used" };
  if (new Date(i.invite.expiresAt).getTime() <= i.now) return { ok: false, error: "invite_expired" };
  if (i.invite.ownerId === i.joinerId) return { ok: false, error: "own_family" };
  if (!i.ownerFamilyActive) return { ok: false, error: "family_inactive" };
  if (i.joinerAlreadyInFamily) return { ok: false, error: "already_in_family" };
  if (i.memberCount >= FAMILY_MAX_MEMBERS) return { ok: false, error: "family_full" };
  return { ok: true };
}

/** Giống `create_family_invite`: cần gói family hợp lệ, tối đa 3 lời mời chưa dùng / còn hạn */
export function checkCreateInvite(i: { ownerFamilyActive: boolean; pendingInvites: number }): { ok: true } | { ok: false; error: FamilyError } {
  if (!i.ownerFamilyActive) return { ok: false, error: "family_plan_required" };
  if (i.pendingInvites >= FAMILY_MAX_PENDING_INVITES) return { ok: false, error: "invite_limit" };
  return { ok: true };
}

/** Lời mời còn dùng được (chưa dùng, chưa hết hạn) — để đếm "pending" ở UI */
export const isInvitePending = (inv: { usedBy: string | null; expiresAt: string | number | Date }, now: number) =>
  !inv.usedBy && new Date(inv.expiresAt).getTime() > now;
