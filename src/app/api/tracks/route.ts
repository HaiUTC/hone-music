import { NextResponse, type NextRequest } from "next/server";
import { getArtistQueue } from "@/use-cases/get-artist-queue";

/** Danh sách bài để phát nhanh từ popover search: /api/tracks?artist=<id> */
export async function GET(req: NextRequest) {
  const artist = req.nextUrl.searchParams.get("artist");
  return NextResponse.json(artist ? await getArtistQueue(artist) : []);
}
