import { NextResponse, type NextRequest } from "next/server";
import { supabaseService } from "@/infra/supabase/service";
import { premiumGate } from "@/use-cases/require-premium";
import { translateAi, translateModel } from "@/use-cases/translate-ai";
import { translateLyrics } from "@/use-cases/translate-lyrics";
import { parseTranslateRequest } from "@/use-cases/translate-lyrics-input";

const NO_STORE = { "Cache-Control": "private, no-store" };
const STATUS = { not_found: 404, no_lyrics: 422, too_long: 422, failed: 502 } as const;
export const maxDuration = 60; // bài dài dịch nhiều nhóm

/**
 * Dịch lyrics (Premium): `{ trackId, lang }` → `{ lines: string[], cached }` — `lines[i]` là bản dịch của dòng i trong lyrics đã tách bằng `lyricsLines`
 * ("" cho dòng trống). 401 chưa đăng nhập · 403 `premium_required` · 400 input sai · 404 không thấy bài · 422 không có lời / quá dài · 502 dịch lỗi.
 * Đọc lời bằng client của người dùng (RLS); ghi bản dịch chung bằng service role.
 */
export async function POST(req: NextRequest) {
  const gate = await premiumGate();
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE });
  const body = await req.json().catch(() => null);
  const parsed = parseTranslateRequest(body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400, headers: NO_STORE });
  const res = await translateLyrics(gate.sb, supabaseService(), parsed.value, { ai: translateAi, model: translateModel() });
  if ("error" in res) return NextResponse.json({ error: res.error, code: res.code }, { status: STATUS[res.code], headers: NO_STORE });
  return NextResponse.json({ lines: res.lines, cached: res.cached }, { headers: NO_STORE });
}
