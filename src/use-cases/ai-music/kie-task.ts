/**
 * Chuẩn hoá kết quả task nhạc của kie.ai về MỘT dạng (thuần). Docs mô tả hơn một dạng nên đọc cả:
 *  · recordInfo chung: data.state (waiting|queuing|generating|success|fail) + data.resultJson (chuỗi JSON) / data.response.data[]
 *  · recordInfo kiểu Suno: data.status (PENDING|TEXT_SUCCESS|FIRST_SUCCESS|SUCCESS|…FAILED|SENSITIVE_WORD_ERROR) + data.response.sunoData[]
 *  · callback: data.callbackType + data.data[] (audio_url, image_url…)
 * Mọi nhánh đều chịu thiếu trường: không chắc dạng nào thì hiểu là "đang chạy" chứ không đoán là thành công.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export type KieTrack = { providerId: string; title: string; audioUrl: string; imageUrl: string | null; duration: number; tags: string };
export type KieTask =
  | { state: "pending"; stage: string }
  | { state: "failed"; reason: string; message: string }
  | { state: "ready"; tracks: KieTrack[] };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const s = (v: unknown) => (typeof v === "string" ? v : "");
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const https = (v: unknown) => { const u = s(v); return u.startsWith("https://") ? u : null; }; // chỉ nhận https (không tải từ http: / file: / nội bộ)

const parseJson = (v: unknown): unknown => { if (typeof v !== "string" || !v) return v; try { return JSON.parse(v); } catch { return null; } };

function tracksFrom(list: unknown): KieTrack[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((raw) => {
    const t = obj(raw);
    const audioUrl = https(t.audio_url ?? t.audioUrl ?? t.source_audio_url ?? t.sourceAudioUrl);
    if (!audioUrl) return []; // bài chưa có file (giai đoạn text) → bỏ
    return [{ providerId: s(t.id) || audioUrl, title: s(t.title).trim(), audioUrl, imageUrl: https(t.image_url ?? t.imageUrl ?? t.source_image_url ?? t.sourceImageUrl), duration: n(t.duration), tags: s(t.tags) }];
  });
}

const FAIL_STATUS: Record<string, string> = {
  CREATE_TASK_FAILED: "create_failed", GENERATE_AUDIO_FAILED: "generate_failed", CALLBACK_EXCEPTION: "callback_failed", SENSITIVE_WORD_ERROR: "sensitive",
};

/** Phản hồi của GET /api/v1/jobs/recordInfo (cả lớp ngoài { code, data }) hoặc body callback → KieTask. */
export function normalizeKieTask(body: unknown): KieTask {
  const root = obj(body);
  if (typeof root.code === "number" && root.code !== 200 && !root.data) return { state: "failed", reason: "provider_error", message: s(root.msg) };
  const data = obj(root.data);

  // callback: { code, msg, data: { callbackType, task_id, data: [...] } }
  if ("callbackType" in data) {
    if (root.code !== 200) return { state: "failed", reason: "generate_failed", message: s(root.msg) };
    if (data.callbackType !== "complete") return { state: "pending", stage: s(data.callbackType) };
    const tracks = tracksFrom(data.data);
    return tracks.length ? { state: "ready", tracks } : { state: "failed", reason: "no_audio", message: "The provider returned no audio." };
  }

  const state = s(data.state).toLowerCase();
  const status = s(data.status).toUpperCase();
  const resp = obj(data.response);
  const result = parseJson(data.resultJson);
  const fromResponse = tracksFrom(resp.data ?? resp.sunoData);
  const fromResult = tracksFrom(Array.isArray(result) ? result : obj(result).data ?? obj(result).tracks);
  const tracks = fromResponse.length ? fromResponse : fromResult;

  if (state === "fail" || status in FAIL_STATUS) {
    return { state: "failed", reason: status in FAIL_STATUS ? FAIL_STATUS[status] : s(data.failCode) || "generate_failed", message: s(data.failMsg) || s(data.errorMessage) || s(root.msg) };
  }
  if (state === "success" || status === "SUCCESS") {
    return tracks.length ? { state: "ready", tracks } : { state: "failed", reason: "no_audio", message: "The provider returned no audio." };
  }
  return { state: "pending", stage: state || status.toLowerCase() || "waiting" };
}

/** Chữ ký webhook kie.ai: base64(HMAC-SHA256(`${taskId}.${timestamp}`, key)). So sánh thời gian hằng số; timestamp lệch quá `toleranceSec` giây bị từ chối (chống phát lại). */
export function verifyKieSignature(i: { taskId: string; timestamp: string | null; signature: string | null; key: string; nowSec: number; toleranceSec?: number }): boolean {
  if (!i.taskId || !i.timestamp || !i.signature || !i.key) return false;
  const ts = Number(i.timestamp);
  if (!Number.isFinite(ts) || Math.abs(i.nowSec - ts) > (i.toleranceSec ?? 600)) return false;
  const expected = createHmac("sha256", i.key).update(`${i.taskId}.${i.timestamp}`).digest();
  let got: Buffer;
  try { got = Buffer.from(i.signature, "base64"); } catch { return false; }
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** taskId trong body callback (Suno dùng `data.task_id`; các model khác `data.taskId`). */
export const callbackTaskId = (body: unknown): string => { const d = obj(obj(body).data); return s(d.task_id) || s(d.taskId); };
