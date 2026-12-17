import { supabaseServer } from "@/infra/supabase/server";
import { isInviteCode as isUuid } from "@/use-cases/get-invite";
import { listRadios } from "@/use-cases/list-radios";
import { resolveTracks, TRACK_JOIN_COLUMNS, type TrackJoin } from "@/use-cases/to-list-track";

/** Dữ liệu trang radio của một nghệ sĩ (null nếu id sai hoặc admin chưa bật radio này). */
export async function getRadioPage(artistId: string) {
  if (!isUuid(artistId)) return null;
  const sb = await supabaseServer();
  const [radio] = await listRadios(sb, artistId);
  if (!radio) return null;
  const { data: rows, error } = radio.trackIds.length ? await sb.from("tracks").select(TRACK_JOIN_COLUMNS).in("id", radio.trackIds) : { data: [], error: null };
  if (error) throw new Error(`tracks: ${error.message}`);
  const byId = new Map(((rows ?? []) as unknown as TrackJoin[]).map((t) => [t.id, t]));
  const tracks = await resolveTracks(sb, radio.trackIds.flatMap((id) => byId.get(id) ?? []));
  return { radio, tracks, totalSeconds: tracks.reduce((sum, t) => sum + t.duration, 0) };
}
