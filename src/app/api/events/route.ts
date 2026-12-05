import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/infra/supabase/server";
import { parseEventInput } from "@/use-cases/play-event-input";

const MAX_BODY = 2048; // payload hợp lệ chỉ vài trăm byte

/**
 * POST /api/events — nhận sự kiện nghe (`play`) và lượt mở link chia sẻ (`share_visit`) của người đã đăng nhập (proxy.ts chặn khách).
 * Validate rồi gọi RPC `record_play` / `record_share_visit` bằng client của chính user (RLS + auth.uid()); server quyết định có tính lượt hay không.
 * 204 kể cả khi RPC bỏ qua (trùng phiên, quá giới hạn…): client không cần biết. Payload sai → 400.
 */
export async function POST(req: NextRequest) {
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_BODY) return new NextResponse(null, { status: 400 });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return new NextResponse(null, { status: 400 }); }
  const ev = parseEventInput(body);
  if (!ev) return new NextResponse(null, { status: 400 });

  const sb = await supabaseServer();
  const { error } = ev.type === "play"
    ? await sb.rpc("record_play", { p_track: ev.trackId, p_session: ev.sessionId, p_played_ms: ev.playedMs, p_completed: ev.completed, p_source_type: ev.sourceType, p_source_id: ev.sourceId })
    : await sb.rpc("record_share_visit", { p_type: ev.entity, p_id: ev.id, p_sharer: ev.sharerId });
  if (error) {
    if (error.message.includes("not authenticated")) return new NextResponse(null, { status: 401 });
    console.error("events:", error.message);
    return new NextResponse(null, { status: 500 });
  }
  return new NextResponse(null, { status: 204 });
}
