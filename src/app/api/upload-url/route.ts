import { NextResponse, type NextRequest } from "next/server";
import { presignUpload, r2Configured } from "@/infra/r2";
import { supabaseServer } from "@/infra/supabase/server";
import { coverKeyFor, parseCoverUpload } from "@/use-cases/cover-upload";
import { isInviteCode } from "@/use-cases/get-invite";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Cấp URL upload ảnh bìa playlist (thành viên của playlist mới được). Body: { playlistId, contentType, size } → { uploadUrl, key }. */
export async function POST(req: NextRequest) {
  if (!r2Configured()) return fail("Image uploads aren't set up yet", 503);
  const body = await req.json().catch(() => null);
  const playlistId = body?.playlistId;
  if (typeof playlistId !== "string" || !isInviteCode(playlistId)) return fail("Invalid playlist", 400);
  const parsed = parseCoverUpload(body.contentType, body.size);
  if ("error" in parsed) return fail(parsed.error, 400);

  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return fail("Not signed in", 401);
  const { count } = await sb.from("playlist_members").select("user_id", { count: "exact", head: true }).eq("playlist_id", playlistId).eq("user_id", user.id);
  if (!count) return fail("You can't edit this playlist", 403);

  const key = coverKeyFor(playlistId, parsed.ext);
  return NextResponse.json({ key, uploadUrl: await presignUpload(key, body.contentType, body.size) });
}
