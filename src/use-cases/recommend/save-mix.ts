/** Tạo playlist PRIVATE của user từ một danh sách bài có thứ tự (Save mix as playlist; AI Playlist dùng lại). */
import type { SupabaseClient } from "@supabase/supabase-js";

const NAME_MAX = 100; // khớp parsePlaylistInput
const DESC_MAX = 300;

/** Gỡ playlist vừa tạo mà chèn bài lỗi. Trả `error` khác null nếu KHÔNG gỡ được. */
export type Undo = (playlistId: string) => Promise<{ error: { message: string } | null }>;

/**
 * Hai bước: tạo playlist, rồi chèn bài MỘT LƯỢT. Chèn bài lỗi → gỡ playlist vừa tạo (không để playlist rỗng nằm lại); gỡ lỗi cũng báo, không nuốt.
 * `undo` mặc định xoá bằng chính client của user — nhưng RLS (migration 0002) chỉ cho ADMIN xoá playlist, nên user thường xoá sẽ được 0 dòng:
 * mặc định đó phát hiện và BÁO LỖI thay vì im lặng để lại playlist. Server nên truyền `undo` dùng service role (xem infra/playlist-undo.ts).
 * `added_at` tăng dần từng mili giây vì playlist sắp theo `added_at` (cùng một lệnh insert thì `now()` trùng nhau, thứ tự sẽ lộn).
 */
export async function createPlaylistWithTracks(
  sb: SupabaseClient, userId: string, input: { name: string; description?: string | null; trackIds: string[] }, opts: { now?: Date; undo?: Undo } = {},
): Promise<{ id: string } | { error: string }> {
  const name = input.name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim();
  if (!name) return { error: "Name is required" };
  const ids = [...new Set(input.trackIds)];
  if (!ids.length) return { error: "Nothing to save yet" };
  const description = input.description?.trim().slice(0, DESC_MAX).trim() || null;

  const created = await sb.from("playlists").insert({ owner_id: userId, name, description, is_public: false }).select("id").single();
  if (created.error || !created.data) return { error: created.error?.message ?? "Couldn't create the playlist" };
  const id = created.data.id as string;

  const base = (opts.now ?? new Date()).getTime();
  const add = await sb.from("playlist_tracks").insert(ids.map((track_id, i) => ({ playlist_id: id, track_id, added_at: new Date(base + i).toISOString() })));
  if (add.error) {
    const undo = await (opts.undo ?? userUndo(sb))(id);
    return { error: undo.error ? `${add.error.message} (and couldn't clean up: ${undo.error.message})` : add.error.message };
  }
  return { id };
}

/** Mặc định: xoá bằng client của user và KIỂM tra có dòng nào bị xoá không (RLS chặn thì 0 dòng, không có lỗi). */
const userUndo = (sb: SupabaseClient): Undo => async (id) => {
  const r = await sb.from("playlists").delete().eq("id", id).select("id");
  if (r.error) return { error: r.error };
  return r.data?.length ? { error: null } : { error: { message: "no permission to delete it" } };
};
