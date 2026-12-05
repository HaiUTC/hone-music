import { NextResponse, type NextRequest } from "next/server";
import { queueAi } from "@/use-cases/recommend/queue-ai";
import { parseSimilarQuery } from "@/use-cases/recommend/queue-input";
import { similarQueue } from "@/use-cases/recommend/similar-queue";
import { premiumGate } from "@/use-cases/require-premium";

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * Autoplay (Premium): bài kế tiếp giống bài đang nghe. `?track=<id>&seed=<id,id…>&exclude=<id,id…>&limit=<1–20>` → ListTrack[] (có thể ít hơn `limit`, hoặc rỗng).
 * 401 chưa đăng nhập · 403 `premium_required` · 400 input sai. Không gọi AI.
 */
export async function GET(req: NextRequest) {
  const gate = await premiumGate();
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE });
  const parsed = parseSimilarQuery(req.nextUrl.searchParams);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400, headers: NO_STORE });
  try {
    const tracks = await similarQueue(gate.sb, gate.user.id, parsed.value, { model: queueAi().model });
    return NextResponse.json(tracks, { headers: NO_STORE });
  } catch (e) {
    console.error("[queue/similar]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Couldn't build the queue" }, { status: 500, headers: NO_STORE });
  }
}
