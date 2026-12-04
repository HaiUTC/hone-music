import { NextResponse, type NextRequest } from "next/server";
import { getArtistInfo } from "@/use-cases/get-artist-info";

/** /api/artist-info?id=<uuid> → { id, name, bio, image } hoặc null (panel Now playing; server dựng sẵn URL ảnh). */
export async function GET(req: NextRequest) {
  return NextResponse.json(await getArtistInfo(req.nextUrl.searchParams.get("id") ?? ""));
}
