import type { SupabaseClient } from "@supabase/supabase-js";

export type AuditRow = { id: string; at: string; admin: string; target: string | null; action: string };

const ACTION_LABELS: Record<string, string> = { view_user_listening: "Viewed listening history" };
export const actionLabel = (a: string) => ACTION_LABELS[a] ?? a;

/** Các lần xem gần nhất của admin (mới nhất trước). Người đã bị xoá hiện "(deleted user)". */
export async function getAuditLog(sb: SupabaseClient, limit = 20): Promise<AuditRow[]> {
  const a = await sb.from("admin_audit").select("id,admin_id,action,target_user,created_at").order("created_at", { ascending: false }).limit(Math.min(100, Math.max(1, Math.floor(limit))));
  if (a.error) throw new Error(`admin_audit: ${a.error.message}`);
  const rows = (a.data ?? []) as { id: string; admin_id: string | null; action: string; target_user: string | null; created_at: string }[];
  const ids = [...new Set(rows.flatMap((r) => [r.admin_id, r.target_user]).filter((x): x is string => !!x))];
  const names = new Map<string, string>();
  if (ids.length) {
    const p = await sb.from("profiles").select("id,display_name").in("id", ids);
    if (p.error) throw new Error(`profiles: ${p.error.message}`);
    for (const x of (p.data ?? []) as { id: string; display_name: string }[]) names.set(x.id, x.display_name);
  }
  const who = (id: string | null) => (id ? names.get(id) ?? "(deleted user)" : null);
  return rows.map((r) => ({ id: r.id, at: r.created_at, admin: who(r.admin_id) ?? "(deleted user)", target: who(r.target_user), action: r.action }));
}
