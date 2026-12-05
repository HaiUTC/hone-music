import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { isPremium } from "@/use-cases/is-premium";
import { TRACK_COLUMNS, toListTrack, type TrackRow } from "@/use-cases/to-list-track";

/** Trang profile user: playlist công khai + các bài công khai (RLS tự ẩn bài / playlist private của người khác). `isMe` = đang xem hồ sơ của chính mình. */
export async function getUserPage(id: string) {
  const sb = await supabaseServer();
  const { data: p } = await sb.from("public_profiles").select("id,display_name,avatar_key,is_hone").eq("id", id).maybeSingle();
  if (!p) return null;
  const [{ data: { user } }, { data: lists }, { data }] = await Promise.all([
    sb.auth.getUser(),
    sb.from("playlists").select("id,name,cover_key").eq("owner_id", id).eq("is_public", true).order("created_at", { ascending: false }),
    sb.from("tracks").select(TRACK_COLUMNS).eq("owner_id", id).order("created_at", { ascending: false }),
  ]);
  return {
    id: p.id as string,
    name: p.display_name as string,
    image: mediaUrl(p.avatar_key),
    hone: !!p.is_hone,
    isMe: user?.id === id,
    /** người XEM có Premium không (quyết định nút Blend mở hay khoá); chỉ tính khi xem hồ sơ người khác */
    viewerPremium: user && user.id !== id ? await isPremium(sb) : false,
    playlists: (lists ?? []).map((l) => ({ id: l.id as string, name: l.name as string, image: mediaUrl(l.cover_key) })),
    tracks: ((data ?? []) as TrackRow[]).map((t) => toListTrack(t, p.display_name, `/user/${id}`)),
  };
}
