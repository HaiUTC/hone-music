// Bảng gói ↔ Stripe `lookup_key` (một nguồn sự thật cho app + scripts/stripe-setup.mjs dùng cùng giá trị).
// Giá đơn vị cent USD. Trả theo năm = 10 tháng ("2 months free").

export type Plan = "individual" | "family";
export type Interval = "month" | "year";
export type PlanKey = "individual_monthly" | "individual_yearly" | "family_monthly" | "family_yearly";

export const PLAN_KEYS: readonly PlanKey[] = ["individual_monthly", "individual_yearly", "family_monthly", "family_yearly"];

export const PLAN_INFO: Record<Plan, { name: string; seats: number; monthlyCents: number; yearlyCents: number }> = {
  individual: { name: "Individual", seats: 1, monthlyCents: 1290, yearlyCents: 12900 },
  family: { name: "Family", seats: 4, monthlyCents: 2490, yearlyCents: 24900 },
};

export const planKeyOf = (plan: Plan, interval: Interval): PlanKey => `${plan}_${interval === "month" ? "monthly" : "yearly"}`;

/** `individual_yearly` → { plan: "individual", interval: "year" }; không phải lookup_key của hone → null */
export function planFromLookupKey(key: string | null | undefined): { plan: Plan; interval: Interval } | null {
  const m = /^(individual|family)_(monthly|yearly)$/.exec(key ?? "");
  return m ? { plan: m[1] as Plan, interval: m[2] === "monthly" ? "month" : "year" } : null;
}

/** Dữ liệu từ client (form) → PlanKey hợp lệ hoặc null */
export const parsePlanKey = (v: unknown): PlanKey | null => (typeof v === "string" && (PLAN_KEYS as readonly string[]).includes(v) ? (v as PlanKey) : null);

export const priceCents = (plan: Plan, interval: Interval) => (interval === "month" ? PLAN_INFO[plan].monthlyCents : PLAN_INFO[plan].yearlyCents);

/** 1290 → "$12.90", 12900 → "$129" */
export const formatUsd = (cents: number) => `$${cents % 100 === 0 ? cents / 100 : (cents / 100).toFixed(2)}`;

export const planName = (plan: string | null | undefined) => (plan === "individual" || plan === "family" ? PLAN_INFO[plan].name : "Premium");
