import { NextResponse, type NextRequest } from "next/server";
import { presignUpload, r2Configured } from "@/infra/r2";
import { supabaseServer } from "@/infra/supabase/server";
import { artistImageKeyFor, coverKeyFor, parseCoverUpload } from "@/use-cases/cover-upload";
import { isInviteCode as isUuid } from "@/use-cases/get-invite";
import { requireAdmin } from "@/use-cases/require-admin";
import { audioKeyFor, parseAudioUpload, trackCoverKeyFor } from "@/use-cases/track-upload";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Cấp URL upload. Body: { contentType, size } + một trong:
 * - playlistId: ảnh bìa playlist (thành viên của playlist)
 * - artistId: ảnh nghệ sĩ (admin)
 * - trackId + kind ("audio" | "cover"): file nhạc (mp3 / m4a ≤ 15 MB) hoặc ảnh bìa của bài (admin)
 * → { uploadUrl, key }. Client phải PUT kèm đúng `content-type` và `cache-control: UPLOAD_CACHE_CONTROL`.
 */
export async function POST(req: NextRequest) {
  if (!r2Configured()) return fail("Uploads aren't set up yet", 503);
  const body = await req.json().catch(() => null);
  const { playlistId, artistId, trackId, kind } = body ?? {};
  const target = [trackId, artistId, playlistId].find((v) => typeof v === "string");
  if (typeof target !== "string" || !isUuid(target)) return fail("Invalid request", 400);

  const isAudio = typeof trackId === "string" && kind === "audio";
  if (typeof trackId === "string" && !isAudio && kind !== "cover") return fail("Invalid request", 400);
  const parsed = isAudio ? parseAudioUpload(body.contentType, body.size) : parseCoverUpload(body.contentType, body.size);
  if ("error" in parsed) return fail(parsed.error, 400);

  let key: string;
  if (typeof trackId === "string" || typeof artistId === "string") {
    if (!(await requireAdmin())) return fail("Admins only", 403);
    key = typeof trackId === "string" ? (isAudio ? audioKeyFor(trackId, parsed.ext) : trackCoverKeyFor(trackId, parsed.ext)) : artistImageKeyFor(artistId, parsed.ext);
  } else {
    const sb = await supabaseServer();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return fail("Not signed in", 401);
    const { count } = await sb.from("playlist_members").select("user_id", { count: "exact", head: true }).eq("playlist_id", playlistId).eq("user_id", user.id);
    if (!count) return fail("You can't edit this playlist", 403);
    key = coverKeyFor(playlistId, parsed.ext);
  }
  return NextResponse.json({ key, uploadUrl: await presignUpload(key, body.contentType, body.size) });
}
