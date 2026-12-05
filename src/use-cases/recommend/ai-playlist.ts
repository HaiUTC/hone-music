/** AI Playlist (Premium): câu mô tả → chọn bài như mood queue gõ tự do → AI đặt tên → playlist riêng. Không có hạn mức AI (Alex chốt). */
import type { SupabaseClient } from "@supabase/supabase-js";
import { AI_PLAYLIST, fallbackName, NOT_ENOUGH_MESSAGE, type AiPlaylistInput } from "./ai-playlist-input";
import { moodQueue, type QueueAi } from "./mood-queue";
import { createPlaylistWithTracks, type Undo } from "./save-mix";

/** Đặt tên bằng AI. Trả null khi không dùng được; lỗi thì ném (use-case tự bắt). */
export type NamingAi = (prompt: string, titles: string[]) => Promise<{ name: string; description: string } | null>;

export type AiPlaylistResult = { id: string; name: string; count: number } | { error: string; code: "not_enough" | "failed" };

/**
 * 1. Chọn bài (embedding + ý định + xếp theo đường cong; AI hỏng thì tìm theo từ khoá).
 * 2. Ít hơn 5 bài → KHÔNG tạo playlist rỗng / lèo tèo, báo rõ.
 * 3. Đặt tên + mô tả bằng AI (chỉ dựa vào câu + tên bài đưa vào); AI lỗi / trả rác → tên mặc định "Mood: …".
 * 4. Tạo playlist private + chèn bài một lượt (lỗi thì rollback, xem createPlaylistWithTracks).
 */
export async function createAiPlaylist(
  sb: SupabaseClient, userId: string, input: AiPlaylistInput,
  deps: { model: string; ai: QueueAi | null; name: NamingAi | null; now?: Date; undo?: Undo },
): Promise<AiPlaylistResult> {
  const tracks = await moodQueue(sb, { kind: "prompt", prompt: input.prompt, length: input.length }, { model: deps.model, ai: deps.ai });
  if (tracks.length < AI_PLAYLIST.minTracks) return { error: NOT_ENOUGH_MESSAGE, code: "not_enough" };

  let naming: { name: string; description: string } | null = null;
  if (deps.name) {
    try { naming = await deps.name(input.prompt, tracks.map((t) => t.title)); } catch (e) { console.error("[ai-playlist] naming failed, using default:", e instanceof Error ? e.message : "error"); }
  }
  const { name, description } = naming ?? { name: fallbackName(input.prompt), description: "" };

  const res = await createPlaylistWithTracks(sb, userId, { name, description, trackIds: tracks.map((t) => t.id) }, { now: deps.now, undo: deps.undo });
  return "error" in res ? { error: res.error, code: "failed" } : { id: res.id, name, count: tracks.length };
}
