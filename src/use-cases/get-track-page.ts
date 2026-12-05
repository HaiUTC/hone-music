import { supabaseServer } from "@/infra/supabase/server";
import { isUuid } from "@/use-cases/play-event-input";
import { TRACK_COLUMNS, TRACK_JOIN_COLUMNS, resolveTracks, toListTrack, type TrackJoin, type TrackRow } from "@/use-cases/to-list-track";

/** Dữ liệu trang /track/[id]. null = không tồn tại hoặc người xem không đọc được (RLS tự ẩn bài Suno private của người khác). */
export async function getTrackPage(id: string) {
  if (!isUuid(id)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("tracks").select(TRACK_JOIN_COLUMNS).eq("id", id).maybeSingle();
  if (!data) return null;
  const row = data as unknown as TrackJoin;
  const [track] = await resolveTracks(sb, [row]);

  // "More from <artist>": các bài khác của nghệ sĩ (bài Suno không có nghệ sĩ → không có mục này)
  let more: Awaited<ReturnType<typeof resolveTracks>> = [];
  if (row.artist_id) {
    const { data: others } = await sb.from("tracks").select(TRACK_COLUMNS).eq("artist_id", row.artist_id).neq("id", id).order("created_at", { ascending: false }).limit(10);
    more = ((others ?? []) as TrackRow[]).map((t) => toListTrack(t, track.artist, track.artistHref));
  }
  return { track, artistId: row.artist_id, more };
}
