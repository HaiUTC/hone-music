/** Tạo playlist PRIVATE của user từ một danh sách bài có thứ tự (Save mix as playlist; AI Playlist dùng lại). */
import type { SupabaseClient } from "@supabase/supabase-js";

const NAME_MAX = 100; // khớp parsePlaylistInput
const DESC_MAX = 300;

/**
 * Hai bước: tạo playlist, rồi chèn bài MỘT LƯỢT. Chèn bài lỗi → xoá playlist vừa tạo (không để playlist rỗng nằm lại); xoá lỗi cũng báo, không nuốt.
 * `added_at` tăng dần từng mili giây vì playlist sắp theo `added_at` (cùng một lệnh insert thì `now()` trùng nhau, thứ tự sẽ lộn).
 */
export async function createPlaylistWithTracks(
  sb: SupabaseClient, userId: string, input: { name: string; description?: string | null; trackIds: string[] }, now = new Date(),
): Promise<{ id: string } | { error: string }> {
  const name = input.name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim();
  if (!name) return { error: "Name is required" };
  const ids = [...new Set(input.trackIds)];
  if (!ids.length) return { error: "Nothing to save yet" };
  const description = input.description?.trim().slice(0, DESC_MAX).trim() || null;

  const created = await sb.from("playlists").insert({ owner_id: userId, name, description, is_public: false }).select("id").single();
  if (created.error || !created.data) return { error: created.error?.message ?? "Couldn't create the playlist" };
  const id = created.data.id as string;

  const base = now.getTime();
  const add = await sb.from("playlist_tracks").insert(ids.map((track_id, i) => ({ playlist_id: id, track_id, added_at: new Date(base + i).toISOString() })));
  if (add.error) {
    const undo = await sb.from("playlists").delete().eq("id", id);
    return { error: undo.error ? `${add.error.message} (and couldn't clean up: ${undo.error.message})` : add.error.message };
  }
  return { id };
}
