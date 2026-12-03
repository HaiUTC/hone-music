import { NextResponse, type NextRequest } from "next/server";
import { suggest, suggestSongs } from "@/use-cases/search";

/** Gợi ý cho ô search (đã qua guard đăng nhập ở proxy). `?kind=songs` → chỉ bài hát. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim().slice(0, 100) ?? "";
  const songsOnly = req.nextUrl.searchParams.get("kind") === "songs";
  return NextResponse.json(q ? await (songsOnly ? suggestSongs(q) : suggest(q)) : []);
}
