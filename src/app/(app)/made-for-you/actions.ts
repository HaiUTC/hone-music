"use server";

import { revalidatePath } from "next/cache";
import { getMix } from "@/use-cases/list-made-for-you";
import { needsPremium, parseMixKind } from "@/use-cases/recommend/mix-kind";
import { createPlaylistWithTracks } from "@/use-cases/recommend/save-mix";
import { deleteNewPlaylist } from "@/infra/playlist-undo";
import { supabaseServer } from "@/infra/supabase/server";

/**
 * "Save as playlist": tính lại mix Ở SERVER (không tin danh sách bài từ client) rồi tạo playlist private của người gọi.
 * Daily Mix / Discover cần Premium (kiểm lại ở đây, không dựa vào UI).
 */
export async function saveMixAsPlaylist(kindRaw: string): Promise<{ id?: string; error?: string }> {
  const kind = parseMixKind(kindRaw);
  if (!kind) return { error: "Unknown mix" };
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { error: "Please sign in" };
  const { premium, mix } = await getMix(kind);
  if (needsPremium(kind) && !premium) return { error: "Premium required" };
  if (!mix || !mix.tracks.length) return { error: "This mix isn't available right now" };
  const res = await createPlaylistWithTracks(sb, user.id, { name: mix.title, description: mix.description, trackIds: mix.tracks.map((t) => t.id) }, { undo: deleteNewPlaylist });
  if ("error" in res) return { error: res.error };
  revalidatePath("/", "layout"); // sidebar hiện playlist mới
  return { id: res.id };
}
