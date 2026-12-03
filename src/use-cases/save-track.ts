import type { SupabaseClient } from "@supabase/supabase-js";

// File này cố ý không import alias "@/…" để test được trực tiếp bằng Node (scripts/test-save-track.mjs).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_IDS = 200;

export type SaveChange = { liked?: boolean; add: string[]; remove: string[] };

/**
 * Áp dụng thay đổi từ popover "Add to playlist" cho một bài: thích / bỏ thích + thêm vào / gỡ khỏi các playlist.
 * Quyền do RLS quyết định (chỉ thành viên playlist mới thêm/gỡ được). `touched` = id playlist đã thay đổi (để revalidate).
 */
export async function applyTrackSaves(sb: SupabaseClient, userId: string, trackId: string, c: SaveChange): Promise<{ error?: string; touched: string[] }> {
  const ids = [...c.add, ...c.remove];
  if (!UUID.test(trackId) || ids.some((i) => !UUID.test(i)) || ids.length > MAX_IDS) return { error: "Invalid request", touched: [] };
  const fail = { error: "Couldn't save your changes", touched: [] as string[] };

  if (c.liked !== undefined) {
    const { error } = c.liked
      ? await sb.from("likes").upsert({ user_id: userId, track_id: trackId }, { onConflict: "user_id,track_id", ignoreDuplicates: true })
      : await sb.from("likes").delete().eq("user_id", userId).eq("track_id", trackId);
    if (error) return fail;
  }
  if (c.add.length) {
    const { error } = await sb.from("playlist_tracks").upsert(c.add.map((playlist_id) => ({ playlist_id, track_id: trackId })), { onConflict: "playlist_id,track_id", ignoreDuplicates: true });
    if (error) return fail;
  }
  if (c.remove.length) {
    const { error } = await sb.from("playlist_tracks").delete().in("playlist_id", c.remove).eq("track_id", trackId);
    if (error) return fail;
  }
  return { touched: ids };
}

/** "New playlist" từ một bài: playlist tên = tên bài, ảnh bìa = ảnh bài (nếu có), đã chứa bài đó. */
export async function createPlaylistFromTrack(sb: SupabaseClient, userId: string, trackId: string): Promise<{ error: string } | { id: string; name: string }> {
  if (!UUID.test(trackId)) return { error: "Invalid request" };
  const { data: track } = await sb.from("tracks").select("title,cover_key").eq("id", trackId).maybeSingle();
  if (!track) return { error: "Song not found" };

  const name = String(track.title ?? "").trim().slice(0, 100) || "New playlist";
  const { data: pl, error } = await sb.from("playlists").insert({ owner_id: userId, name, cover_key: track.cover_key }).select("id").single();
  if (error || !pl) return { error: "Couldn't create the playlist" };

  const { error: addErr } = await sb.from("playlist_tracks").insert({ playlist_id: pl.id, track_id: trackId });
  if (addErr) {
    await sb.rpc("leave_playlist", { pid: pl.id }); // người tạo là thành viên duy nhất → xoá hẳn
    return { error: "Couldn't add the song" };
  }
  return { id: pl.id as string, name };
}
