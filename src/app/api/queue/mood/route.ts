import { NextResponse, type NextRequest } from "next/server";
import { moodQueue } from "@/use-cases/recommend/mood-queue";
import { queueAi } from "@/use-cases/recommend/queue-ai";
import { parseMoodRequest } from "@/use-cases/recommend/queue-input";
import { premiumGate } from "@/use-cases/require-premium";

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * Hàng đợi theo mood (Premium). Body: đúng một trong `{ mood }` (chip, không gọi AI) / `{ prompt }` (gõ tự do ≤ 200 ký tự) + `length` (1–30, mặc định 20) → ListTrack[].
 * Mảng rỗng = catalog chưa đủ bài (client hiện "Not enough songs yet"). 401 · 403 `premium_required` · 400 input sai.
 */
export async function POST(req: NextRequest) {
  const gate = await premiumGate();
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE });
  const parsed = parseMoodRequest(await req.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400, headers: NO_STORE });
  try {
    const { model, ai } = queueAi();
    return NextResponse.json(await moodQueue(gate.sb, parsed.value, { model, ai }), { headers: NO_STORE });
  } catch (e) {
    console.error("[queue/mood]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Couldn't build the queue" }, { status: 500, headers: NO_STORE });
  }
}
