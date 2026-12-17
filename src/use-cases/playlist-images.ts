import type { SupabaseClient } from "@supabase/supabase-js";
import { mediaUrl } from "@/infra/media";

type One<T> = T | T[] | null | undefined;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/** Ảnh hiển thị của playlist: ảnh tự đặt, chưa có thì lấy ảnh bài đầu tiên (cùng thứ tự với trang playlist). */
export async function playlistImages(sb: SupabaseClient, lists: readonly { id: string; cover_key: string | null }[]): Promise<Map<string, string | null>> {
  const images = new Map(lists.map((p) => [p.id, mediaUrl(p.cover_key)]));
  const bare = lists.filter((p) => !p.cover_key).map((p) => p.id);
  if (!bare.length) return images;
  const { data } = await sb.from("playlists").select("id,playlist_tracks(added_at,tracks(cover_key))").in("id", bare)
    .order("added_at", { referencedTable: "playlist_tracks" }).limit(1, { referencedTable: "playlist_tracks" });
  for (const p of data ?? []) {
    const first = one(p.playlist_tracks as One<{ tracks: One<{ cover_key: string | null }> }>);
    images.set(p.id as string, mediaUrl(one(first?.tracks)?.cover_key));
  }
  return images;
}
