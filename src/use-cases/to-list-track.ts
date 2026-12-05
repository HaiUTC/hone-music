import type { SupabaseClient } from "@supabase/supabase-js";
import { mediaUrl } from "@/infra/media";
import type { ListTrack, Track } from "@/domain/types";
import { trackSrc } from "@/use-cases/track-src";

export type TrackRow = Pick<Track, "id" | "title" | "audio_key" | "cover_key" | "duration" | "access">;
export const TRACK_COLUMNS = "id,title,audio_key,cover_key,duration,access";

export const toListTrack = (t: TrackRow, artist: string, artistHref: string): ListTrack => ({
  id: t.id,
  title: t.title,
  artist,
  artistHref,
  cover: mediaUrl(t.cover_key),
  src: trackSrc(t, mediaUrl), // bài Premium → "/api/stream/<id>"
  duration: t.duration,
  ...(t.access === "premium" ? { access: "premium" as const } : {}),
});

/** Hàng tracks kèm tên nghệ sĩ (join) — dùng khi lấy bài qua bảng khác (playlist…). */
export type TrackJoin = TrackRow & { added_at?: string; artist_id: string | null; owner_id: string | null; artists: { name: string } | { name: string }[] | null };
export const TRACK_JOIN_COLUMNS = `${TRACK_COLUMNS},artist_id,owner_id,artists(name)`;

/** Gắn tên + link "nghệ sĩ": bài của nghệ sĩ → /artist/id; bài Suno → tên chủ bài, /user/id. */
export async function resolveTracks(sb: SupabaseClient, rows: TrackJoin[]): Promise<ListTrack[]> {
  const ownerIds = [...new Set(rows.filter((t) => !t.artist_id && t.owner_id).map((t) => t.owner_id!))];
  const { data: owners } = ownerIds.length ? await sb.from("public_profiles").select("id,display_name").in("id", ownerIds) : { data: [] };
  const ownerName = new Map((owners ?? []).map((o) => [o.id as string, o.display_name as string]));
  return rows.map((t) => {
    const a = Array.isArray(t.artists) ? t.artists[0] : t.artists;
    const track = t.artist_id
      ? toListTrack(t, a?.name ?? "", `/artist/${t.artist_id}`)
      : toListTrack(t, ownerName.get(t.owner_id!) ?? "", `/user/${t.owner_id}`);
    return t.added_at ? { ...track, addedAt: t.added_at } : track;
  });
}
