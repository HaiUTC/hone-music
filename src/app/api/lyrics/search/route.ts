import { NextResponse, type NextRequest } from "next/server";
import { rankLyrics, toHit } from "@/use-cases/lyrics";
import { requireAdmin } from "@/use-cases/require-admin";
import { plainText } from "@/use-cases/track-upload";

/**
 * Tìm lyric ở LRCLIB theo tên bài (kèm nghệ sĩ nếu có) cho form upload nhạc của admin.
 * /api/lyrics/search?title=…&artist=…&duration=… → { hits } (Synced trước Plain; đúng nghệ sĩ + thời lượng gần nhất trước).
 */
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Admins only" }, { status: 403 });
  const q = req.nextUrl.searchParams;
  const title = plainText(q.get("title") ?? "").slice(0, 150);
  if (!title) return NextResponse.json({ error: "Enter a title first" }, { status: 400 });
  const artist = plainText(q.get("artist") ?? "").slice(0, 100) || undefined;
  const duration = Number(q.get("duration")) || undefined;

  const url = new URL("https://lrclib.net/api/search");
  url.searchParams.set("track_name", title);
  if (artist) url.searchParams.set("artist_name", artist);
  try {
    const r = await fetch(url, { headers: { "User-Agent": "hone-music-demo" }, signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!r.ok) throw new Error(String(r.status));
    const raw: unknown = await r.json();
    const hits = (Array.isArray(raw) ? raw : []).map(toHit).filter((h) => h !== null);
    return NextResponse.json({ hits: rankLyrics(hits, { artist, duration }).slice(0, 20) });
  } catch {
    return NextResponse.json({ error: "Couldn't reach the lyrics service. Try again, or paste the lyrics." }, { status: 502 });
  }
}
