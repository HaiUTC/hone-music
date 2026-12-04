import { supabaseServer } from "@/infra/supabase/server";
import type { ListTrack } from "@/domain/types";
import { resolveTracks, TRACK_JOIN_COLUMNS, type TrackJoin } from "@/use-cases/to-list-track";

/** Bài theo danh sách id, giữ đúng thứ tự `ids`. RLS quyết định bài nào xem được; bài đã xoá / bị ẩn tự biến mất. */
export async function listTracksByIds(ids: string[]): Promise<ListTrack[]> {
  if (!ids.length) return [];
  const sb = await supabaseServer();
  const { data } = await sb.from("tracks").select(TRACK_JOIN_COLUMNS).in("id", ids);
  const tracks = await resolveTracks(sb, (data ?? []) as unknown as TrackJoin[]);
  const order = new Map(ids.map((id, i) => [id, i]));
  return tracks.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
}
