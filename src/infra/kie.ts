import { AI_MUSIC_MODEL } from "@/use-cases/ai-music/input";

/** Client mỏng cho kie.ai Music API. Khoá ở KIE_API_KEY (chỉ server). Lỗi mạng / HTTP đều quy về `{ ok:false }` — không ném, không lộ khoá. */
const BASE = "https://api.kie.ai";
const TIMEOUT_MS = 20_000;

export const kieConfigured = () => !!process.env.KIE_API_KEY;

export type CreateResult = { ok: true; taskId: string } | { ok: false; code: number | "network"; msg: string };

async function request(path: string, init: RequestInit = {}): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.KIE_API_KEY}`, "Content-Type": "application/json", ...init.headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json: json && typeof json === "object" ? (json as Record<string, unknown>) : null };
}

/** Tạo task nhạc. `callBackUrl` để kie.ai báo khi xong (đường dự phòng khi user đóng tab). */
export async function kieCreateTask(input: Record<string, unknown>, callBackUrl: string, model = "ai-music-api/generate"): Promise<CreateResult> {
  try {
    const { status, json } = await request("/api/v1/jobs/createTask", { method: "POST", body: JSON.stringify({ model, callBackUrl, input: { model: AI_MUSIC_MODEL, ...input } }) });
    const code = typeof json?.code === "number" ? json.code : status; // docs: lỗi có thể trả HTTP 200 kèm `code`
    const taskId = (json?.data as { taskId?: unknown } | undefined)?.taskId;
    if (code === 200 && typeof taskId === "string" && taskId) return { ok: true, taskId };
    return { ok: false, code, msg: typeof json?.msg === "string" ? json.msg : `HTTP ${status}` };
  } catch (e) {
    return { ok: false, code: "network", msg: e instanceof Error ? e.name : "error" };
  }
}

/** Phản hồi thô của recordInfo (đưa vào normalizeKieTask). Lỗi mạng → null. */
export async function kieGetTask(taskId: string): Promise<unknown> {
  try { return (await request(`/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`)).json; } catch { return null; }
}
