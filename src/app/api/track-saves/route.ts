import { NextResponse, type NextRequest } from "next/server";
import { getTrackSaves } from "@/use-cases/get-track-saves";
import { isInviteCode } from "@/use-cases/get-invite";

/** GET ?trackId=… → bài đã nằm ở đâu (Liked Songs + playlist của user). Đã qua guard đăng nhập ở proxy. */
export async function GET(req: NextRequest) {
  const trackId = req.nextUrl.searchParams.get("trackId") ?? "";
  if (!isInviteCode(trackId)) return NextResponse.json({ error: "Invalid track" }, { status: 400 });
  const data = await getTrackSaves(trackId);
  return data ? NextResponse.json(data) : NextResponse.json({ error: "Not signed in" }, { status: 401 });
}
