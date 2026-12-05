/** Hạn mức AI theo ngày cho các tính năng KHÁC (hàng đợi mood, AI Playlist, dịch lyric…). Search KHÔNG dùng: không credit, không hạn mức (Alex chốt). */
import type { SupabaseClient } from "@supabase/supabase-js";

/** Mỗi lần dùng tính năng AI tốn 1 lượt. free = 0 nghĩa là chỉ Premium. Con số chỉnh sau khi plan 4 / 6 có số liệu thật. */
export const AI_QUOTA = {
  queue_mood: { free: 0, premium: 200 },
  ai_playlist: { free: 0, premium: 30 },
  lyric_translate: { free: 0, premium: 100 },
} as const;
export type AiQuotaKind = keyof typeof AI_QUOTA;

export const isAiQuotaKind = (k: string): k is AiQuotaKind => Object.prototype.hasOwnProperty.call(AI_QUOTA, k);
export const aiQuotaLimit = (kind: AiQuotaKind, premium: boolean) => AI_QUOTA[kind][premium ? "premium" : "free"];

/**
 * Tiêu 1 lượt trong ngày (UTC) của user đang đăng nhập (RPC `consume_ai_quota` dùng auth.uid(), nguyên tử, vượt hạn mức thì không tăng).
 * Client phải là client có phiên của user (supabaseServer), không phải service role.
 */
export async function consumeAiQuota(sb: Pick<SupabaseClient, "rpc">, kind: AiQuotaKind, { premium }: { premium: boolean }): Promise<{ ok: true } | { ok: false; reason: "limit" | "error" }> {
  const limit = aiQuotaLimit(kind, premium);
  if (limit <= 0) return { ok: false, reason: "limit" };
  const { data, error } = await sb.rpc("consume_ai_quota", { p_kind: kind, p_limit: limit });
  if (error) return { ok: false, reason: "error" };
  return data === true ? { ok: true } : { ok: false, reason: "limit" };
}
