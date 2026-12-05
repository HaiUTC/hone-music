import type { SupabaseClient } from "@supabase/supabase-js";
import { presetRange } from "../stats-range";
import { isUuid } from "./get-entity-stats";

/**
 * Lịch sử nghe của MỘT người (mới nhất trước, tối đa 100 dòng trong 90 ngày gần nhất). Mỗi lần gọi RPC `stats_user_listening` tự ghi một dòng `admin_audit`,
 * nên: người không tồn tại / id sai → null và KHÔNG gọi RPC (không để lại vết kiểm toán giả).
 */
export type Listening = {
  user: { id: string; name: string; email: string };
  total: number;
  rows: { trackId: string; title: string; playedAt: string; playedMs: number; completed: boolean; counted: boolean; source: string | null }[];
};
export const LISTENING_DAYS = 90;
export const LISTENING_LIMIT = 100;

export async function getUserListening(sb: SupabaseClient, userId: string, now: Date = new Date()): Promise<Listening | null> {
  if (!isUuid(userId)) return null;
  const u = await sb.from("profiles").select("id,display_name,email").eq("id", userId).maybeSingle();
  if (u.error) throw new Error(`profiles: ${u.error.message}`);
  if (!u.data) return null;
  const { from, to } = presetRange(LISTENING_DAYS, now);
  const { data, error } = await sb.rpc("stats_user_listening", { p_user: userId, p_from: from, p_to: to, p_limit: LISTENING_LIMIT });
  if (error) throw new Error(`stats_user_listening: ${error.message}`);
  const rows = (data ?? []) as { track_id: string; track_title: string | null; played_at: string; played_ms: unknown; completed: boolean; counted: boolean; source_type: string | null; total: unknown }[];
  return {
    user: { id: u.data.id as string, name: u.data.display_name as string, email: u.data.email as string },
    total: Number(rows[0]?.total ?? 0) || 0,
    rows: rows.map((r) => ({ trackId: r.track_id, title: r.track_title ?? "(deleted)", playedAt: r.played_at, playedMs: Number(r.played_ms) || 0, completed: !!r.completed, counted: !!r.counted, source: r.source_type })),
  };
}
