import { NextResponse, type NextRequest } from "next/server";
import { getArtistQueue } from "@/use-cases/get-artist-queue";
import { listTracksByIds } from "@/use-cases/list-tracks-by-ids";
import { parseIds } from "@/use-cases/parse-ids";

/** Danh sách bài: /api/tracks?artist=<id> (phát nhanh từ popover search) hoặc /api/tracks?ids=a,b,c (theo thứ tự id; trang Recently played). */
export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const artist = searchParams.get("artist");
  if (artist) return NextResponse.json(await getArtistQueue(artist));
  return NextResponse.json(await listTracksByIds(parseIds(searchParams.get("ids"))));
}
