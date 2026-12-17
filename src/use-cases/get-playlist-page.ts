import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { resolveTracks, TRACK_JOIN_COLUMNS, type TrackJoin } from "@/use-cases/to-list-track";

/** Dữ liệu trang playlist (null nếu không tồn tại hoặc user không được phép xem — RLS). */
export async function getPlaylistPage(id: string) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  const { data: p } = await sb.from("playlists").select("id,name,description,is_public,owner_id,cover_key").eq("id", id).maybeSingle();
  if (!p) return null;

  const [{ data: rows }, { data: memberRows }] = await Promise.all([
    sb.from("playlist_tracks").select(`added_at,tracks(${TRACK_JOIN_COLUMNS})`).eq("playlist_id", id).order("added_at"),
    sb.from("playlist_members").select("user_id,joined_at").eq("playlist_id", id).order("joined_at"),
  ]);

  const memberIds = (memberRows ?? []).map((m) => m.user_id as string);
  const isMember = !!user && memberIds.includes(user.id);
  // mã mời: chỉ thành viên đọc được (RLS)
  const { data: invite } = isMember ? await sb.from("playlist_invites").select("code").eq("playlist_id", id).maybeSingle() : { data: null };
  const { data: people } = memberIds.length ? await sb.from("public_profiles").select("id,display_name,avatar_key,is_hone").in("id", memberIds) : { data: [] };
  const byId = new Map((people ?? []).map((x) => [x.id as string, x]));
  // chủ đứng đầu, rồi theo thứ tự tham gia
  const members = [p.owner_id as string, ...memberIds.filter((m) => m !== p.owner_id)]
    .filter((m) => byId.has(m))
    .map((m) => ({ id: m, name: byId.get(m)!.display_name as string, avatar: mediaUrl(byId.get(m)!.avatar_key), hone: !!byId.get(m)!.is_hone }));

  // bài mà user không được xem (vd. bài Suno private của người khác) bị RLS ẩn → bỏ qua
  // lưu playlist (chỉ nghe): chỉ có nghĩa với người không phải thành viên xem playlist công khai
  const [{ data: save }, { data: saves }, { data: blend }] = await Promise.all([
    user && !isMember ? sb.from("saved_playlists").select("playlist_id").eq("user_id", user.id).eq("playlist_id", id).maybeSingle() : Promise.resolve({ data: null }),
    sb.rpc("playlist_save_count", { pid: id }),
    // playlist này là Blend? (RLS: chỉ hai người trong Blend đọc được hàng; chưa chạy migration 0013 → lỗi → coi như không phải Blend)
    sb.from("blends").select("match_percent").eq("playlist_id", id).maybeSingle(),
  ]);

  const trackRows = (rows ?? []).flatMap((r) => { const t = (Array.isArray(r.tracks) ? r.tracks[0] : r.tracks) as TrackJoin | null; return t ? [{ ...t, added_at: r.added_at as string }] : []; });

  const tracks = await resolveTracks(sb, trackRows);
  return {
    id: p.id as string,
    name: p.name as string,
    description: p.description as string | null,
    isPublic: p.is_public as boolean,
    cover: mediaUrl(p.cover_key),
    /** ảnh đầu trang: ảnh tự đặt, chưa có thì ảnh bài đầu tiên */
    image: mediaUrl(p.cover_key) ?? tracks[0]?.cover ?? null,
    isMember,
    isOwner: !!user && user.id === p.owner_id,
    ownerId: p.owner_id as string,
    inviteCode: (invite?.code as string | undefined) ?? null,
    memberCount: memberIds.length,
    members,
    canSave: !!user && !isMember && (p.is_public as boolean),
    saved: !!save,
    saves: Number(saves ?? 0),
    blend: blend ? { matchPercent: (blend.match_percent as number | null) ?? null } : null,
    totalSeconds: tracks.reduce((sum, t) => sum + t.duration, 0),
    tracks,
  };
}
