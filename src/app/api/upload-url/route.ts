import { NextResponse, type NextRequest } from "next/server";
import { deleteObject, premiumConfigured, presignUpload, r2Configured } from "@/infra/r2";
import { supabaseServer } from "@/infra/supabase/server";
import { artistImageKeyFor, avatarKeyFor, coverKeyFor, isArtistImageKey, isAvatarKey, isCoverKey, parseCoverUpload } from "@/use-cases/cover-upload";
import { isInviteCode as isUuid } from "@/use-cases/get-invite";
import { requireAdmin } from "@/use-cases/require-admin";
import { parseAccess, type TrackAccess } from "@/use-cases/track-key-access";
import { audioKeyFor, isTrackAudioKey, isTrackCoverKey, parseAudioUpload, trackCoverKeyFor } from "@/use-cases/track-upload";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Đích upload đã qua kiểm quyền: cấp key mới, nhận ra key của mình, và các key đang được DB dùng. */
type Access = { make: (ext: string) => string; owns: (key: unknown) => boolean; current: () => Promise<(string | null | undefined)[]> };

/** Body hợp lệ → loại file (audio hay ảnh); sai → null. Body có `avatar: true` (ảnh đại diện của chính mình) hoặc một trong playlistId / artistId / trackId (+ kind "audio" | "cover" cho bài). */
function parseTarget(body: Record<string, unknown> | null): { isAudio: boolean } | null {
  const { playlistId, artistId, trackId, kind } = body ?? {};
  if (body?.avatar === true) return typeof trackId === "string" || typeof artistId === "string" || typeof playlistId === "string" ? null : { isAudio: false };
  const target = [trackId, artistId, playlistId].find((v) => typeof v === "string");
  if (typeof target !== "string" || !isUuid(target)) return null;
  const isAudio = typeof trackId === "string" && kind === "audio";
  if (typeof trackId === "string" && !isAudio && kind !== "cover") return null;
  return { isAudio };
}

/** Kiểm quyền theo đích: bài / nghệ sĩ → admin; ảnh bìa playlist → thành viên của playlist. */
async function authorize(body: Record<string, string>, isAudio: boolean, audioAccess: TrackAccess): Promise<Access | NextResponse> {
  const { playlistId, artistId, trackId } = body;
  if ((body.avatar as unknown) === true) {
    const sb = await supabaseServer();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return fail("Not signed in", 401);
    return {
      make: (ext) => avatarKeyFor(user.id, ext),
      owns: (key) => isAvatarKey(user.id, key),
      current: async () => [(await sb.from("profiles").select("avatar_key").eq("id", user.id).maybeSingle()).data?.avatar_key],
    };
  }
  if (typeof trackId === "string" || typeof artistId === "string") {
    const admin = await requireAdmin();
    if (!admin) return fail("Admins only", 403);
    if (typeof trackId === "string") {
      return {
        make: (ext) => (isAudio ? audioKeyFor(trackId, ext, audioAccess) : trackCoverKeyFor(trackId, ext)),
        owns: (key) => (isAudio ? isTrackAudioKey(trackId, key) : isTrackCoverKey(trackId, key)),
        current: async () => { const { data } = await admin.sb.from("tracks").select("audio_key, cover_key").eq("id", trackId).maybeSingle(); return [data?.audio_key, data?.cover_key]; },
      };
    }
    return {
      make: (ext) => artistImageKeyFor(artistId, ext),
      owns: (key) => isArtistImageKey(artistId, key),
      current: async () => { const { data } = await admin.sb.from("artists").select("image_key,cover_key,about_key").eq("id", artistId).maybeSingle(); return [data?.image_key, data?.cover_key, data?.about_key]; },
    };
  }
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return fail("Not signed in", 401);
  const { count } = await sb.from("playlist_members").select("user_id", { count: "exact", head: true }).eq("playlist_id", playlistId).eq("user_id", user.id);
  if (!count) return fail("You can't edit this playlist", 403);
  return {
    make: (ext) => coverKeyFor(playlistId, ext),
    owns: (key) => isCoverKey(playlistId, key),
    current: async () => [(await sb.from("playlists").select("cover_key").eq("id", playlistId).maybeSingle()).data?.cover_key],
  };
}

/**
 * Cấp URL upload. Body: { contentType, size } + một trong:
 * - avatar: true: ảnh đại diện của chính mình (đã đăng nhập)
 * - playlistId: ảnh bìa playlist (thành viên của playlist)
 * - artistId: ảnh nghệ sĩ (admin)
 * - trackId + kind ("audio" | "cover"): file nhạc (mp3 / m4a ≤ 15 MB) hoặc ảnh bìa của bài (admin). Nhạc nhận thêm `access` ("free" mặc định | "premium"):
 *   premium → key `premium/tracks/<id>/…` + PUT lên bucket PRIVATE (503 nếu chưa cấu hình R2_PREMIUM_BUCKET, không bao giờ rơi về bucket public)
 * → { uploadUrl, key }. Client phải PUT kèm đúng `content-type` và `cache-control: UPLOAD_CACHE_CONTROL`.
 */
export async function POST(req: NextRequest) {
  if (!r2Configured()) return fail("Uploads aren't set up yet", 503);
  const body = await req.json().catch(() => null);
  const target = parseTarget(body);
  if (!target) return fail("Invalid request", 400);
  const parsed = target.isAudio ? parseAudioUpload(body.contentType, body.size) : parseCoverUpload(body.contentType, body.size);
  if ("error" in parsed) return fail(parsed.error, 400);
  const audioAccess = body.access === undefined ? "free" : parseAccess(body.access);
  if (target.isAudio && !audioAccess) return fail("Invalid request", 400);
  const access = await authorize(body, target.isAudio, audioAccess ?? "free");
  if (access instanceof NextResponse) return access;
  if (target.isAudio && audioAccess === "premium" && !premiumConfigured()) return fail("Premium storage isn't set up yet", 503);
  const key = access.make(parsed.ext);
  return NextResponse.json({ key, uploadUrl: await presignUpload(key, body.contentType, body.size) });
}

/**
 * Xoá file đã upload nhưng chưa lưu (client gọi sau khi chọn file mới thay file tạm trước đó). Body: cùng đích như POST + { key }.
 * Chỉ xoá key do mình cấp cho đúng đích này và KHÔNG phải key đang được DB dùng.
 */
export async function DELETE(req: NextRequest) {
  if (!r2Configured()) return fail("Uploads aren't set up yet", 503);
  const body = await req.json().catch(() => null);
  const target = parseTarget(body);
  if (!target) return fail("Invalid request", 400);
  const access = await authorize(body, target.isAudio, "free"); // DELETE chỉ dùng owns(): nhận cả key free lẫn premium của bài
  if (access instanceof NextResponse) return access;
  if (!access.owns(body.key) || (await access.current()).includes(body.key)) return fail("Invalid request", 400);
  await deleteObject(body.key);
  return NextResponse.json({ ok: true });
}
