import { supabaseServer } from "@/infra/supabase/server";
import { resolveTracks, TRACK_JOIN_COLUMNS, type TrackJoin } from "@/use-cases/to-list-track";

/** Bài đã thích của user hiện tại (mới thích trước) + tên hiển thị. */
export async function listLikedTracks() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { me: "", tracks: [] };
  const [{ data: rows }, { data: me }] = await Promise.all([
    sb.from("likes").select(`created_at,tracks(${TRACK_JOIN_COLUMNS})`).eq("user_id", user.id).order("created_at", { ascending: false }),
    sb.from("public_profiles").select("display_name").eq("id", user.id).maybeSingle(),
  ]);
  const trackRows = (rows ?? []).flatMap((r) => { const t = (Array.isArray(r.tracks) ? r.tracks[0] : r.tracks) as TrackJoin | null; return t ? [{ ...t, added_at: r.created_at as string }] : []; });
  return { me: (me?.display_name as string | undefined) ?? "", tracks: await resolveTracks(sb, trackRows) };
}
