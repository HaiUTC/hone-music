import { PLAN_INFO, type Interval, type Plan } from "../stripe-plans";

/** Một dòng bảng `subscriptions` (chỉ các cột cần). `status` đúng chuỗi Stripe. */
export type SubRow = { plan: string; interval: string; status: string; created_at?: string | null; updated_at?: string | null };

/** Gói còn tính doanh thu: active / trialing. `past_due` chưa trả được tiền nên không tính (khác ân hạn Premium). */
const BILLABLE = new Set(["active", "trialing"]);
const known = (r: SubRow): r is SubRow & { plan: Plan; interval: Interval } => (r.plan === "individual" || r.plan === "family") && (r.interval === "month" || r.interval === "year");

/** Tiền mỗi THÁNG của một gói (cent): trả năm thì chia 12, làm tròn. */
export const monthlyCents = (plan: Plan, interval: Interval) => (interval === "month" ? PLAN_INFO[plan].monthlyCents : Math.round(PLAN_INFO[plan].yearlyCents / 12));

/** MRR (cent) = tổng tiền tháng của mọi gói active / trialing. Dòng lạ (plan / interval không biết) bỏ qua. */
export const mrrCents = (rows: readonly SubRow[]) => rows.filter((r) => known(r) && BILLABLE.has(r.status)).reduce((s, r) => s + monthlyCents(r.plan as Plan, r.interval as Interval), 0);

export type PlanCounts = Record<`${Plan}_${Interval}`, number> & { total: number };

/** Số gói đang tính doanh thu theo gói × chu kỳ. */
export function planCounts(rows: readonly SubRow[]): PlanCounts {
  const out: PlanCounts = { individual_month: 0, individual_year: 0, family_month: 0, family_year: 0, total: 0 };
  for (const r of rows) if (known(r) && BILLABLE.has(r.status)) { out[`${r.plan}_${r.interval}`]++; out.total++; }
  return out;
}

const inWindow = (iso: string | null | undefined, from: number, to: number) => { const t = iso ? new Date(iso).getTime() : NaN; return Number.isFinite(t) && t >= from && t < to; };

/** Người mới = gói tạo trong [from, to). Người huỷ = gói đã `canceled` và lần cập nhật cuối nằm trong [from, to) (xấp xỉ: app không lưu ngày huỷ riêng). */
export function subscriberMovement(rows: readonly SubRow[], from: string, to: string) {
  const f = new Date(from).getTime(), t = new Date(to).getTime();
  return {
    added: rows.filter((r) => known(r) && inWindow(r.created_at, f, t)).length,
    canceled: rows.filter((r) => known(r) && r.status === "canceled" && inWindow(r.updated_at, f, t)).length,
  };
}
