import { aiMusicDeps } from "@/infra/ai-music-deps";
import { callbackTaskId, verifyKieSignature } from "@/use-cases/ai-music/kie-task";
import { findJobByTask, refreshAiMusicJob } from "@/use-cases/ai-music/flow";

export const maxDuration = 60; // tải 2 bài mp3 từ kie.ai về R2

/**
 * Callback của kie.ai khi task nhạc xong (đường dự phòng khi user đã đóng tab). proxy.ts cho qua không cần đăng nhập.
 * KHÔNG tin nội dung body: chữ ký webhook của kie.ai không bao phủ body, nên body chỉ dùng để biết task id,
 * kết quả thật luôn lấy lại bằng recordInfo (refreshAiMusicJob). Nếu đặt KIE_WEBHOOK_HMAC_KEY thì còn kiểm chữ ký (kèm chống phát lại).
 * Trả 200 cho mọi task lạ để kie.ai không gọi lại mãi; 401 chỉ khi chữ ký sai.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const taskId = callbackTaskId(body);
  const hmacKey = process.env.KIE_WEBHOOK_HMAC_KEY;
  if (hmacKey) {
    const ok = verifyKieSignature({ taskId, timestamp: req.headers.get("x-webhook-timestamp"), signature: req.headers.get("x-webhook-signature"), key: hmacKey, nowSec: Math.floor(Date.now() / 1000) });
    if (!ok) return Response.json({ error: "invalid_signature" }, { status: 401 });
  }
  const deps = aiMusicDeps();
  const jobId = await findJobByTask(deps, taskId);
  if (!jobId) return Response.json({ received: true });
  try {
    await refreshAiMusicJob(deps, jobId); // không truyền userId: nội bộ
  } catch (e) {
    console.error("[ai-music callback]", e instanceof Error ? e.message : e);
    return Response.json({ error: "processing_failed" }, { status: 500 }); // kie.ai sẽ gọi lại
  }
  return Response.json({ received: true });
}
