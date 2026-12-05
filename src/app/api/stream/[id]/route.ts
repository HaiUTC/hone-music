import { NextResponse, type NextRequest } from "next/server";
import { mediaUrl } from "@/infra/media";
import { supabaseServer } from "@/infra/supabase/server";
import { authorizeStream } from "@/use-cases/authorize-stream";
import { isInviteCode as isUuid } from "@/use-cases/get-invite";
import { isPremium } from "@/use-cases/is-premium";
import { buildStreamUrl, createStreamToken, isValidSigningSecret } from "@/use-cases/stream-token";

// Không bao giờ cache: kết quả phụ thuộc người gọi + token hết hạn.
const NO_STORE = { "Cache-Control": "private, no-store" };
const fail = (status: number, error: string) => NextResponse.json({ error }, { status, headers: NO_STORE });

/**
 * Nguồn phát của mọi bài (`src` của bài Premium là `/api/stream/<id>`). Quyết định nằm ở authorizeStream (hàm thuần, có test):
 *   chưa đăng nhập 401 · không thấy bài (RLS) 404 · bài free → 302 URL công khai · bài premium: không Premium 403 `premium_required`,
 *   có Premium → 302 sang Cloudflare Worker kèm token HMAC (hết hạn sau 4 giờ). Worker mới là nơi đọc bucket private.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return fail(404, "not_found");
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  // đọc bằng client của người dùng: RLS quyết bài nào họ được thấy (bài Suno private của người khác → 404)
  const track = user ? (await sb.from("tracks").select("id, audio_key, access").eq("id", id).maybeSingle()).data : null;
  // chỉ hỏi is_premium khi cần (bài premium); lỗi / không biết → coi như không Premium (authorizeStream đóng khi null)
  const premium = user && track?.access === "premium" ? await isPremium(sb) : null;

  const d = authorizeStream({ user, track, premium });
  if (d.status !== 302) return fail(d.status, d.error);

  if (d.kind === "public") {
    const url = mediaUrl(d.audioKey);
    return url ? NextResponse.redirect(url, { status: 302, headers: NO_STORE }) : fail(404, "not_found");
  }

  const base = process.env.STREAM_BASE_URL;
  const secret = process.env.STREAM_SIGNING_KEY;
  if (!base || !isValidSigningSecret(secret)) {
    console.error("[stream] STREAM_BASE_URL / STREAM_SIGNING_KEY chưa cấu hình");
    return fail(503, "streaming_not_configured");
  }
  const { exp, sig } = await createStreamToken(secret, d.audioKey, Math.floor(Date.now() / 1000));
  return NextResponse.redirect(buildStreamUrl(base, d.audioKey, exp, sig), { status: 302, headers: NO_STORE });
}
