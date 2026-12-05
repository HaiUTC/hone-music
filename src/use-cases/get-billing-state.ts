import type { SupabaseClient } from "@supabase/supabase-js";
import { mediaUrl } from "@/infra/media";
import { isPremium } from "@/use-cases/is-premium";
import { seatsLeft } from "@/use-cases/family-rules";

export type OwnSubscription = { plan: string; interval: string; status: string; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean };
export type FamilyMember = { id: string; name: string; avatar: string | null; joinedAt: string };
export type FamilyInvite = { code: string; expiresAt: string };
export type FamilyView =
  | { role: "owner"; members: FamilyMember[]; invites: FamilyInvite[]; seatsLeft: number }
  | { role: "member"; ownerName: string };

export type BillingState = { now: number; premium: boolean; own: OwnSubscription | null; hasCustomer: boolean; family: FamilyView | null };

/** Tất cả những gì tab Premium trong hồ sơ cần, bằng client của user (RLS chỉ trả dòng của chính họ + gia đình họ). */
export async function getBillingState(sb: SupabaseClient, userId: string): Promise<BillingState> {
  const now = Date.now(); // ở đây (không phải trong component) để trang dùng chung một mốc thời gian; gọi sau `await connection()`
  const [premium, subRes, custRes, memberOf, ownedMembers, invites] = await Promise.all([
    isPremium(sb),
    sb.from("subscriptions").select("plan,interval,status,current_period_end,cancel_at_period_end").eq("user_id", userId).maybeSingle(),
    sb.from("billing_customers").select("user_id").eq("user_id", userId).maybeSingle(),
    sb.from("family_members").select("owner_id").eq("member_id", userId).maybeSingle(),
    sb.from("family_members").select("member_id,joined_at").eq("owner_id", userId).order("joined_at"),
    sb.from("family_invites").select("code,expires_at").eq("owner_id", userId).is("used_by", null).gt("expires_at", new Date(now).toISOString()).order("created_at"),
  ]);
  const s = subRes.data;
  const own: OwnSubscription | null = s
    ? { plan: s.plan, interval: s.interval, status: s.status, currentPeriodEnd: s.current_period_end, cancelAtPeriodEnd: s.cancel_at_period_end }
    : null;

  let family: FamilyView | null = null;
  const owned = ownedMembers.data ?? [];
  if (own?.plan === "family" || owned.length > 0) {
    const ids = owned.map((m) => m.member_id as string);
    const { data: profiles } = ids.length ? await sb.from("public_profiles").select("id,display_name,avatar_key").in("id", ids) : { data: [] };
    const byId = new Map((profiles ?? []).map((p) => [p.id as string, p]));
    family = {
      role: "owner",
      members: owned.map((m) => ({ id: m.member_id, name: byId.get(m.member_id)?.display_name ?? "Member", avatar: mediaUrl(byId.get(m.member_id)?.avatar_key), joinedAt: m.joined_at })),
      invites: (invites.data ?? []).map((i) => ({ code: i.code, expiresAt: i.expires_at })),
      seatsLeft: seatsLeft(owned.length),
    };
  } else if (memberOf.data) {
    const { data: owner } = await sb.from("public_profiles").select("display_name").eq("id", memberOf.data.owner_id).maybeSingle();
    family = { role: "member", ownerName: owner?.display_name ?? "the owner" };
  }
  return { now, premium, own, hasCustomer: !!custRes.data, family };
}
