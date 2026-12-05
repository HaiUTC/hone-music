"use server";

import { revalidatePath } from "next/cache";
import { deleteNewPlaylist } from "@/infra/playlist-undo";
import { createAiPlaylist as run } from "@/use-cases/recommend/ai-playlist";
import { parseAiPlaylistInput } from "@/use-cases/recommend/ai-playlist-input";
import { namingAi, queueAi } from "@/use-cases/recommend/queue-ai";
import { premiumGate } from "@/use-cases/require-premium";

/** AI Playlist (Premium): tạo playlist private từ câu mô tả. Trả `{ id }` (client mở trang playlist) hoặc `{ error }`. Kiểm Premium ở server. */
export async function createAiPlaylist(input: { prompt: string; length?: number }): Promise<{ id?: string; error?: string }> {
  const gate = await premiumGate();
  if (!gate.ok) return { error: gate.status === 401 ? "Please sign in" : "AI playlists are for Premium members" };
  const parsed = parseAiPlaylistInput(input);
  if ("error" in parsed) return { error: parsed.error };
  try {
    const { model, ai } = queueAi();
    const res = await run(gate.sb, gate.user.id, parsed.value, { model, ai, name: namingAi(), undo: deleteNewPlaylist });
    if ("error" in res) return { error: res.error };
    revalidatePath("/", "layout"); // sidebar hiện playlist mới
    return { id: res.id };
  } catch (e) {
    console.error("[createAiPlaylist]", e instanceof Error ? e.message : e);
    return { error: "Couldn't create the playlist. Please try again." };
  }
}
