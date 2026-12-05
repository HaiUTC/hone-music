import type { SupabaseClient } from "@supabase/supabase-js";
import { subscriptionGrantsPremium } from "../premium-status";
import { presetRange } from "../stats-range";
import { mrrCents, planCounts, subscriberMovement, type PlanCounts } from "./mrr";
import { planName } from "../stripe-plans";

export type SubscriptionRow = { user_id: string; plan: string; interval: string; status: string; current_period_end: string | null; created_at: string | null; updated_at: string | null };
type MemberRow = { member_id: string; owner_id: string; joined_at: string };

/** Premium của một người, cho cột ở trang Users. Gói của mình còn hiệu lực → tên gói; không thì thành viên Family của chủ còn gói family hiệu lực → "Family member"; còn lại Free. */
export type UserPlan = { label: "Free" | "Individual" | "Family" | "Family member"; until: string | null };

export function userPlan(own: SubscriptionRow | null, ownerSub: SubscriptionRow | null, now: number): UserPlan {
  if (own && subscriptionGrantsPremium(own.status, own.current_period_end, now)) return { label: planName(own.plan) as UserPlan["label"], until: own.current_period_end };
  if (ownerSub && ownerSub.plan === "family" && subscriptionGrantsPremium(ownerSub.status, ownerSub.current_period_end, now)) return { label: "Family member", until: ownerSub.current_period_end };
  return { label: "Free", until: null };
}

export type FamilyRow = {
  ownerId: string; ownerName: string; active: boolean; status: string | null;
  members: { id: string; name: string; joinedAt: string }[]; pendingInvites: number;
};
export type Subscribers = {
  counts: PlanCounts; mrrCents: number; added30: number; canceled30: number; families: FamilyRow[];
};

const SEATS = 3; // chủ + 3 thành viên (khớp 0009b_family.sql)
export const FAMILY_MEMBER_LIMIT = SEATS;

async function load(sb: SupabaseClient) {
  const [subs, fam] = await Promise.all([
    sb.from("subscriptions").select("user_id,plan,interval,status,current_period_end,created_at,updated_at"),
    sb.from("family_members").select("member_id,owner_id,joined_at"),
  ]);
  if (subs.error) throw new Error(`subscriptions: ${subs.error.message}`);
  if (fam.error) throw new Error(`family_members: ${fam.error.message}`);
  return { subs: (subs.data ?? []) as SubscriptionRow[], members: (fam.data ?? []) as MemberRow[] };
}

/** Số người đăng ký, MRR, người mới / huỷ 30 ngày, và từng gia đình (chủ + thành viên + số link mời còn hiệu lực — KHÔNG có mã mời). */
export async function getSubscribers(sb: SupabaseClient, now: Date = new Date()): Promise<Subscribers> {
  const { subs, members } = await load(sb);
  const { from, to } = presetRange(30, now);
  const mv = subscriberMovement(subs, from, to);

  const owners = [...new Set([...subs.filter((s) => s.plan === "family").map((s) => s.user_id), ...members.map((m) => m.owner_id)])];
  const ids = [...new Set([...owners, ...members.map((m) => m.member_id)])];
  const names = new Map<string, string>();
  if (ids.length) {
    const p = await sb.from("profiles").select("id,display_name").in("id", ids);
    if (p.error) throw new Error(`profiles: ${p.error.message}`);
    for (const x of (p.data ?? []) as { id: string; display_name: string }[]) names.set(x.id, x.display_name);
  }
  const inv = await sb.rpc("admin_family_invite_counts");
  if (inv.error) throw new Error(`admin_family_invite_counts: ${inv.error.message}`);
  const pending = new Map(((inv.data ?? []) as { owner_id: string; pending: unknown }[]).map((r) => [r.owner_id, Number(r.pending) || 0]));

  const subOf = new Map(subs.map((s) => [s.user_id, s]));
  const families: FamilyRow[] = owners.map((o) => {
    const s = subOf.get(o) ?? null;
    return {
      ownerId: o, ownerName: names.get(o) ?? "(deleted user)", status: s?.status ?? null,
      active: !!s && s.plan === "family" && subscriptionGrantsPremium(s.status, s.current_period_end, now.getTime()),
      members: members.filter((m) => m.owner_id === o).sort((a, b) => a.joined_at.localeCompare(b.joined_at)).map((m) => ({ id: m.member_id, name: names.get(m.member_id) ?? "(deleted user)", joinedAt: m.joined_at })),
      pendingInvites: pending.get(o) ?? 0,
    };
  }).sort((a, b) => Number(b.active) - Number(a.active) || a.ownerName.localeCompare(b.ownerName));

  return { counts: planCounts(subs), mrrCents: mrrCents(subs), added30: mv.added, canceled30: mv.canceled, families };
}

/** Premium của mọi người đang có Premium (cột ở trang Users). Người không có trong kết quả = Free. */
export async function getUserPlans(sb: SupabaseClient, now: Date = new Date()): Promise<Record<string, UserPlan>> {
  const { subs, members } = await load(sb);
  const subOf = new Map(subs.map((s) => [s.user_id, s]));
  const out: Record<string, UserPlan> = {};
  for (const s of subs) { const p = userPlan(s, null, now.getTime()); if (p.label !== "Free") out[s.user_id] = p; }
  for (const m of members) {
    if (out[m.member_id]) continue;
    const p = userPlan(subOf.get(m.member_id) ?? null, subOf.get(m.owner_id) ?? null, now.getTime());
    if (p.label !== "Free") out[m.member_id] = p;
  }
  return out;
}
