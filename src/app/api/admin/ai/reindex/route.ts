import { NextResponse, type NextRequest } from "next/server";
import { aiConfigured } from "@/infra/ai";
import { supabaseAdmin } from "@/infra/supabase/server";
import { indexTrack, listIndexCandidates } from "@/use-cases/index-track-ai";
import { parseReindexBody } from "@/use-cases/reindex-input";
import { requireAdmin } from "@/use-cases/require-admin";

export const maxDuration = 60;
const BUDGET_MS = 45_000; // hết ngân sách thời gian thì dừng, trả tiến độ để gọi tiếp

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Lập chỉ mục AI lại (chỉ admin). Body JSON: `{ trackId, force? }` hoặc `{ all: true, limit? }`.
 * `all`: các bài nhạc admin còn thiếu / lỗi thời, xử lý TUẦN TỰ tối đa `limit` bài mỗi lần; trả tiến độ để gọi lại cho tới khi `remaining = 0`.
 */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return fail("Admins only", 403);
  if (!req.headers.get("content-type")?.includes("application/json")) return fail("Expected JSON", 415); // form chéo trang không gửi được JSON → chặn CSRF
  const input = parseReindexBody(await req.json().catch(() => null));
  if (!input) return fail("Invalid request", 400);
  if (!aiConfigured()) return fail("AI is not configured", 503);

  const sb = supabaseAdmin();
  if ("trackId" in input) {
    const r = await indexTrack(sb, input.trackId, { force: input.force });
    return NextResponse.json(r, { status: r.ok ? 200 : r.reason === "not_found" ? 404 : 502 });
  }

  const todo = (await listIndexCandidates(sb)).filter((c) => c.needs);
  const started = Date.now();
  let done = 0, failed = 0, attempted = 0;
  for (const c of todo.slice(0, input.limit)) {
    if (Date.now() - started > BUDGET_MS) break;
    attempted++;
    const r = await indexTrack(sb, c.id);
    if (r.ok) done++; else failed++;
  }
  return NextResponse.json({ ok: true, processed: attempted, done, failed, remaining: todo.length - done });
}
