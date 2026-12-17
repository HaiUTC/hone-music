/**
 * Luồng nhạc AI: tạo job → chờ → tải file về R2 → tạo bài. Mọi thứ bên ngoài (kie.ai, R2, tải file, DB) truyền vào qua `AiMusicDeps`
 * nên test bằng đồ giả. DB do service role ghi (user không tự chèn job / bài AI).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildCoverInput, buildKieInput, COVER_MAX_SECONDS, jobLabel, type CoverSource, JOB_TIMEOUT_MS, MAX_IN_FLIGHT, parseGenerateInput, type GenerateInput } from "@/use-cases/ai-music/input";
import { normalizeKieTask, type KieTask, type KieTrack } from "@/use-cases/ai-music/kie-task";

export type AiMusicDeps = {
  svc: SupabaseClient;
  kie: {
    configured: () => boolean;
    createTask: (input: Record<string, unknown>, callBackUrl: string, model?: string) => Promise<{ ok: true; taskId: string } | { ok: false; code: number | "network"; msg: string }>;
    getTask: (taskId: string) => Promise<unknown>;
  };
  store: { put: (key: string, body: Uint8Array, contentType: string) => Promise<void>; remove: (key: string) => Promise<void> };
  /** bài nhạc admin để cover (null = không có bài này) */
  coverSource: (trackId: string) => Promise<CoverSource | null>;
  download: (url: string, opts: { maxBytes: number; typePrefixes: string[] }) => Promise<{ bytes: Uint8Array; contentType: string }>;
  newId: () => string;
  now: () => number;
  callbackUrl: string;
};

export type StartResult =
  | { ok: true; jobId: string; label: string }
  | { ok: false; code: "invalid" | "not_configured" | "busy" | "provider_unavailable" | "provider_busy" | "failed"; message: string };

export const START_MESSAGES = {
  not_configured: "AI music isn't set up yet. Please try again later.",
  busy: `You already have ${MAX_IN_FLIGHT} songs being created. Wait for one to finish, then try again.`,
  provider_unavailable: "AI music is temporarily unavailable. Please try again later.",
  provider_busy: "AI music is very busy right now. Please try again in a minute.",
  failed: "Couldn't start your song. Please try again.",
} as const;

export const FAILURE_MESSAGES: Record<string, string> = {
  sensitive: "The description or lyrics were rejected by the content filter. Try rewording them.",
  timeout: "This took too long and was cancelled. Please try again.",
  save_failed: "Your song was made but couldn't be saved. Please try again.",
  no_audio: "The song came back empty. Please try again.",
};
export const COVER_FAILED = "Couldn't cover this song. The music provider may have rejected it — try another song.";
export const failureMessage = (reason: string, mode?: string) =>
  FAILURE_MESSAGES[reason] ?? (mode === "cover" ? COVER_FAILED : "Couldn't create this song. Please try again.");

const iso = (ms: number) => new Date(ms).toISOString();

export async function startAiMusicJob(d: AiMusicDeps, userId: string, raw: unknown): Promise<StartResult> {
  const parsed = parseGenerateInput(raw);
  if (!parsed.ok) return { ok: false, code: "invalid", message: parsed.error };
  if (!d.kie.configured()) return { ok: false, code: "not_configured", message: START_MESSAGES.not_configured };
  try {
    const running = await d.svc.from("suno_jobs").select("id").eq("user_id", userId).in("status", ["pending", "processing"]).gte("created_at", iso(d.now() - JOB_TIMEOUT_MS));
    if (running.error) throw new Error(`suno_jobs: ${running.error.message}`);
    if ((running.data ?? []).length >= MAX_IN_FLIGHT) return { ok: false, code: "busy", message: START_MESSAGES.busy };

    const input = parsed.value;
    let source: CoverSource | null = null;
    if (input.mode === "cover") {
      source = await d.coverSource(input.trackId);
      if (!source) return { ok: false, code: "invalid", message: "That song isn't available." };
      if (source.duration > COVER_MAX_SECONDS) return { ok: false, code: "invalid", message: "Songs longer than 8 minutes can't be covered." };
    }

    const label = jobLabel(input, source?.title);
    const ins = await d.svc.from("suno_jobs").insert({ user_id: userId, prompt: label, status: "pending", params: { input: parsed.value, attempts: 0 } }).select("id").single();
    if (ins.error || !ins.data) throw new Error(`suno_jobs insert: ${ins.error?.message}`);
    const jobId = ins.data.id as string;

    const created = input.mode === "cover"
      ? await d.kie.createTask(buildCoverInput(input, source!), d.callbackUrl, "ai-music-api/upload-and-cover-audio")
      : await d.kie.createTask(buildKieInput(input), d.callbackUrl);
    if (!created.ok) {
      await failJob(d, jobId, `provider_${created.code}`);
      const code = created.code === 429 ? "provider_busy" : created.code === 401 || created.code === 402 ? "provider_unavailable" : "failed";
      console.error("[ai-music] createTask:", created.code, created.msg);
      return { ok: false, code, message: START_MESSAGES[code] };
    }
    const upd = await d.svc.from("suno_jobs").update({ provider_task_id: created.taskId, updated_at: iso(d.now()) }).eq("id", jobId);
    if (upd.error) throw new Error(`suno_jobs update: ${upd.error.message}`);
    return { ok: true, jobId, label };
  } catch (e) {
    console.error("[ai-music] start:", e instanceof Error ? e.message : e);
    return { ok: false, code: "failed", message: START_MESSAGES.failed };
  }
}

async function failJob(d: AiMusicDeps, jobId: string, reason: string) {
  await d.svc.from("suno_jobs").update({ status: "failed", error: reason, updated_at: iso(d.now()) }).eq("id", jobId);
}

export type JobView = { id: string; status: "pending" | "done" | "failed"; stage?: string; error?: string; trackIds?: string[] };

type JobRow = { id: string; user_id: string; status: string; provider_task_id: string | null; prompt: string; params: { input?: GenerateInput; attempts?: number } | null; created_at: string };

/**
 * Làm mới một job: hỏi kie.ai → (xong) tải file về R2 + tạo bài. An toàn gọi lặp / song song (claim_ai_job).
 * `userId` có → chỉ chủ job mới làm mới được (server action); không có → nội bộ (callback đã tìm job theo task id).
 */
export async function refreshAiMusicJob(d: AiMusicDeps, jobId: string, userId?: string): Promise<JobView | null> {
  const found = await d.svc.from("suno_jobs").select("id,user_id,status,provider_task_id,prompt,params,created_at").eq("id", jobId).maybeSingle();
  const job = found.data as JobRow | null;
  if (found.error || !job || (userId && job.user_id !== userId)) return null;
  if (job.status === "done") return { id: job.id, status: "done", trackIds: await trackIdsOf(d, job.id) };
  if (job.status === "failed") return { id: job.id, status: "failed", error: await errorOf(d, job.id) };
  if (!job.provider_task_id) return { id: job.id, status: "pending", stage: "starting" }; // vừa tạo, chưa kịp ghi task id

  const task: KieTask = normalizeKieTask(await d.kie.getTask(job.provider_task_id));
  if (task.state === "failed") { console.error("[ai-music] task failed:", task.reason, task.message); await failJob(d, job.id, task.reason); return { id: job.id, status: "failed", error: failureMessage(task.reason, job.params?.input?.mode) }; }
  if (task.state === "pending") {
    if (d.now() - Date.parse(job.created_at) > JOB_TIMEOUT_MS) { await failJob(d, job.id, "timeout"); return { id: job.id, status: "failed", error: failureMessage("timeout") }; }
    return { id: job.id, status: "pending", stage: task.stage };
  }
  return finalizeJob(d, job, task.tracks);
}

async function finalizeJob(d: AiMusicDeps, job: JobRow, tracks: KieTrack[]): Promise<JobView> {
  const claim = await d.svc.rpc("claim_ai_job", { p_job: job.id });
  if (claim.error) { console.error("[ai-music] claim:", claim.error.message); return { id: job.id, status: "pending", stage: "saving" }; }
  if (claim.data !== true) return { id: job.id, status: "pending", stage: "saving" }; // nơi khác đang xử lý

  const uploaded: string[] = [];
  try {
    const rows: Record<string, unknown>[] = [];
    for (const t of tracks.slice(0, 2)) {
      const id = d.newId();
      const audio = await d.download(t.audioUrl, { maxBytes: 40 * 1024 * 1024, typePrefixes: ["audio/"] });
      const audioKey = `tracks/${id}/${d.newId()}.mp3`;
      await d.store.put(audioKey, audio.bytes, "audio/mpeg");
      uploaded.push(audioKey);

      let coverKey: string | null = null;
      if (t.imageUrl) {
        try { // ảnh bìa hỏng không làm hỏng bài
          const img = await d.download(t.imageUrl, { maxBytes: 8 * 1024 * 1024, typePrefixes: ["image/"] });
          const ext = img.contentType === "image/png" ? "png" : img.contentType === "image/webp" ? "webp" : "jpg";
          const key = `tracks/${id}/${d.newId()}.${ext}`;
          await d.store.put(key, img.bytes, img.contentType === "application/octet-stream" ? "image/jpeg" : img.contentType);
          uploaded.push(key);
          coverKey = key;
        } catch { /* bỏ qua */ }
      }
      rows.push({ id, title: t.title || job.prompt || "AI song", owner_id: job.user_id, audio_key: audioKey, cover_key: coverKey, duration: Math.max(0, Math.round(t.duration)), source: "suno", is_public: false, access: "free", ai_job_id: job.id });
    }
    const ins = await d.svc.from("tracks").insert(rows);
    if (ins.error) throw new Error(`tracks insert: ${ins.error.message}`);
    const done = await d.svc.from("suno_jobs").update({ status: "done", error: null, updated_at: iso(d.now()) }).eq("id", job.id);
    if (done.error) throw new Error(`suno_jobs done: ${done.error.message}`);
    return { id: job.id, status: "done", trackIds: rows.map((r) => r.id as string) };
  } catch (e) {
    console.error("[ai-music] finalize:", e instanceof Error ? e.message : e);
    for (const key of uploaded) await d.store.remove(key); // không để file mồ côi
    await d.svc.from("tracks").delete().eq("ai_job_id", job.id); // lỡ chèn được một phần
    const attempts = (job.params?.attempts ?? 0) + 1;
    if (attempts >= 3) { await failJob(d, job.id, "save_failed"); return { id: job.id, status: "failed", error: failureMessage("save_failed") }; }
    // trả về 'pending' để lần làm mới sau thử lại (file ở kie.ai còn 14 ngày)
    await d.svc.from("suno_jobs").update({ status: "pending", error: "save_retry", params: { ...(job.params ?? {}), attempts }, updated_at: iso(d.now()) }).eq("id", job.id);
    return { id: job.id, status: "pending", stage: "saving" };
  }
}

async function trackIdsOf(d: AiMusicDeps, jobId: string): Promise<string[]> {
  const r = await d.svc.from("tracks").select("id").eq("ai_job_id", jobId);
  return ((r.data ?? []) as { id: string }[]).map((x) => x.id);
}
async function errorOf(d: AiMusicDeps, jobId: string): Promise<string> {
  const r = await d.svc.from("suno_jobs").select("error,params").eq("id", jobId).maybeSingle();
  const row = r.data as { error?: string; params?: JobRow["params"] } | null;
  return failureMessage((row?.error ?? "").replace(/^provider_.*/, "provider"), row?.params?.input?.mode);
}

/** Tìm job theo task id của kie.ai (callback). null = không phải job của mình. */
export async function findJobByTask(d: AiMusicDeps, taskId: string): Promise<string | null> {
  if (!taskId) return null;
  const r = await d.svc.from("suno_jobs").select("id").eq("provider_task_id", taskId).maybeSingle();
  return (r.data as { id: string } | null)?.id ?? null;
}
