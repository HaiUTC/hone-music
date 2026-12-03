import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";

export type TrackSaves = {
  liked: boolean;
  likedCount: number;
  playlists: { id: string; name: string; cover: string | null; count: number; hasTrack: boolean }[];
};

/** Dữ liệu cho popover "Add to playlist": bài này đã nằm ở Liked Songs / playlist nào của user (mới cập nhật trước). */
export async function getTrackSaves(trackId: string): Promise<TrackSaves | null> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;

  const [{ count: likedCount }, { data: likedRow }, { data: mem }] = await Promise.all([
    sb.from("likes").select("track_id", { count: "exact", head: true }).eq("user_id", user.id),
    sb.from("likes").select("track_id").eq("user_id", user.id).eq("track_id", trackId).maybeSingle(),
    sb.from("playlist_members").select("playlists(id,name,cover_key,created_at)").eq("user_id", user.id),
  ]);
  const lists = (mem ?? []).map((m) => (Array.isArray(m.playlists) ? m.playlists[0] : m.playlists)).filter(Boolean) as { id: string; name: string; cover_key: string | null; created_at: string }[];

  const { data: rows } = lists.length ? await sb.from("playlist_tracks").select("playlist_id,track_id,added_at").in("playlist_id", lists.map((p) => p.id)) : { data: [] };
  const stat = new Map<string, { count: number; has: boolean; last: string }>();
  for (const r of rows ?? []) {
    const s = stat.get(r.playlist_id) ?? { count: 0, has: false, last: "" };
    s.count++;
    s.has ||= r.track_id === trackId;
    if (r.added_at > s.last) s.last = r.added_at;
    stat.set(r.playlist_id, s);
  }
  const activity = (p: { id: string; created_at: string }) => stat.get(p.id)?.last || p.created_at;

  return {
    liked: !!likedRow,
    likedCount: likedCount ?? 0,
    playlists: lists
      .sort((a, b) => activity(b).localeCompare(activity(a)))
      .map((p) => ({ id: p.id, name: p.name, cover: mediaUrl(p.cover_key), count: stat.get(p.id)?.count ?? 0, hasTrack: stat.get(p.id)?.has ?? false })),
  };
}
