// Luồng nhạc AI với kie.ai / R2 / tải file / Supabase GIẢ (không mạng, không DB thật). Chạy: node scripts/test-ai-music-flow.mjs
import "./lib/ts-alias.mjs";
import { fakeSb } from "./lib/fake-sb.mjs";
const { startAiMusicJob, refreshAiMusicJob, findJobByTask, START_MESSAGES } = await import("../src/use-cases/ai-music/flow.ts");
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const quiet = console.error;
console.error = () => {};

const U = "123e4567-e89b-42d3-a456-426614174000", OTHER = "223e4567-e89b-42d3-a456-426614174000";
const NOW = Date.parse("2026-12-11T10:00:00Z");
const T = (id) => ({ id, audio_url: `https://cdn.example.com/${id}.mp3`, image_url: `https://cdn.example.com/${id}.jpeg`, title: `Song ${id}`, duration: 120.6 });
const READY = { code: 200, data: { state: "success", response: { data: [T("a"), T("b")] } } };

function mk({ jobs = [], claim = () => true, taskResult = READY, create, failDownload = () => false, failPut = () => false, failInsert = false, failures = {}, source = { title: "Stay", lyrics: "la la", url: "https://r2.example/s.mp3", duration: 200 } } = {}) {
  let n = 0;
  const log = { created: [], put: [], removed: [], downloads: [], claims: 0 };
  const svc = fakeSb({ suno_jobs: jobs, tracks: [] }, { rpc: { claim_ai_job: () => { log.claims++; return claim(); } }, fail: failInsert ? { tracks: { insert: "db down" } } : failures, defaults: { suno_jobs: () => ({ params: {}, created_at: new Date(NOW).toISOString() }) } });
  const d = {
    svc,
    kie: {
      configured: () => true,
      createTask: async (input, cb, model) => { log.created.push([input, cb, model]); return create ? create() : { ok: true, taskId: `task_${log.created.length}` }; },
      getTask: async () => (typeof taskResult === "function" ? taskResult() : taskResult),
    },
    coverSource: async () => source,
    store: { put: async (k, b, t) => { if (failPut(k)) throw new Error("r2 down"); log.put.push([k, b.length, t]); }, remove: async (k) => { log.removed.push(k); } },
    download: async (url, opts) => { log.downloads.push([url, opts]); if (failDownload(url)) throw new Error("download_http_500"); return { bytes: new Uint8Array(url.endsWith(".mp3") ? 1000 : 50), contentType: url.endsWith(".mp3") ? "audio/mpeg" : "image/jpeg" }; },
    newId: () => `id${++n}`,
    now: () => NOW,
    callbackUrl: "https://music.honetrade.com/api/ai-music/callback",
  };
  return { d, svc, log };
}
const job = (o = {}) => ({ id: "job1", user_id: U, status: "pending", provider_task_id: "task_x", prompt: "my song", params: { attempts: 0 }, created_at: new Date(NOW - 60_000).toISOString(), ...o });

// ── start
{
  const { d, svc, log } = mk();
  const r = await startAiMusicJob(d, U, { mode: "simple", prompt: "Lofi for studying", instrumental: true });
  check("start hợp lệ: ok + jobId", r.ok && !!r.jobId, J(r));
  const row = svc.db.suno_jobs[0];
  check("job ghi đúng: user, pending, nhãn, task id kie.ai", row.user_id === U && row.status === "pending" && row.prompt === "Lofi for studying" && row.provider_task_id === "task_1", J(row));
  check("gọi kie.ai đúng body + callback", log.created.length === 1 && log.created[0][0].custom_mode === false && log.created[0][0].instrumental === true && log.created[0][1] === d.callbackUrl, J(log.created));
}
{
  const { d, svc, log } = mk();
  d.kie.configured = () => false;
  const r = await startAiMusicJob(d, U, { mode: "simple", prompt: "hello world", instrumental: false });
  check("chưa có KIE_API_KEY → not_configured, KHÔNG tạo job, KHÔNG gọi kie.ai", !r.ok && r.code === "not_configured" && svc.db.suno_jobs.length === 0 && log.created.length === 0, J(r));
}
{
  const { d, svc, log } = mk();
  const r = await startAiMusicJob(d, U, { mode: "simple", prompt: "x", instrumental: false });
  check("đầu vào sai → invalid, không tạo job, không gọi kie.ai", !r.ok && r.code === "invalid" && svc.db.suno_jobs.length === 0 && log.created.length === 0, J(r));
}
{
  const { d, log } = mk({ jobs: [job({ id: "j1", status: "pending" }), job({ id: "j2", status: "processing" })] });
  const r = await startAiMusicJob(d, U, { mode: "simple", prompt: "third song", instrumental: false });
  check("đã có 2 job đang chạy → busy, không gọi kie.ai (trần đồng thời, KHÔNG phải hạn mức lượt)", !r.ok && r.code === "busy" && log.created.length === 0, J(r));
}
{
  const { d } = mk({ jobs: [job({ id: "j1", status: "pending" }), job({ id: "j2", status: "pending", user_id: OTHER })] });
  const r = await startAiMusicJob(d, U, { mode: "simple", prompt: "second song", instrumental: false });
  check("job của NGƯỜI KHÁC không tính vào trần của mình", r.ok === true, J(r));
}
{
  const { d } = mk({ jobs: [job({ id: "j1", status: "done" }), job({ id: "j2", status: "failed" }), job({ id: "j3", status: "done" })] });
  const r = await startAiMusicJob(d, U, { mode: "simple", prompt: "many done jobs", instrumental: false });
  check("job đã xong / hỏng không tính vào trần: Premium tạo bao nhiêu bài tuỳ ý", r.ok === true, J(r));
}
{
  const old = job({ id: "j1", status: "pending", created_at: new Date(NOW - 31 * 60_000).toISOString() });
  const { d } = mk({ jobs: [old, { ...old, id: "j2" }] });
  const r = await startAiMusicJob(d, U, { mode: "simple", prompt: "after stuck jobs", instrumental: false });
  check("job kẹt quá 30 phút không chặn mãi", r.ok === true, J(r));
}
for (const [code, expect] of [[401, "provider_unavailable"], [402, "provider_unavailable"], [429, "provider_busy"], [500, "failed"], ["network", "failed"]]) {
  const { d, svc } = mk({ create: () => ({ ok: false, code, msg: "x" }) });
  const r = await startAiMusicJob(d, U, { mode: "simple", prompt: "provider error test", instrumental: false });
  check(`kie.ai trả ${code} → ${expect}, job đánh dấu failed, thông báo thân thiện (không lộ mã)`, !r.ok && r.code === expect && svc.db.suno_jobs[0].status === "failed" && r.message === START_MESSAGES[expect] && !/401|402|429/.test(r.message), J(r));
}
{
  const { d } = mk({ failures: { suno_jobs: "db down" } });
  const r = await startAiMusicJob(d, U, { mode: "simple", prompt: "db is down", instrumental: false });
  check("DB lỗi → failed, không ném", !r.ok && r.code === "failed", J(r));
}

// ── refresh
{
  const { d, svc, log } = mk({ jobs: [job()] });
  const v = await refreshAiMusicJob(d, "job1", U);
  check("xong → done + 2 bài", v.status === "done" && v.trackIds.length === 2, J(v));
  const [t1, t2] = svc.db.tracks;
  check("bài ghi đúng: chủ, riêng tư, source suno, miễn phí, không nghệ sĩ, thuộc job", [t1, t2].every((t) => t.owner_id === U && t.is_public === false && t.source === "suno" && t.access === "free" && !t.artist_id && t.ai_job_id === "job1"), J(svc.db.tracks));
  check("tiêu đề lấy từ kie.ai, thời lượng làm tròn", t1.title === "Song a" && t2.title === "Song b" && t1.duration === 121, J(t1));
  check("audio + ảnh bìa lên R2 đúng key tracks/<id>/…", log.put.length === 4 && t1.audio_key.startsWith(`tracks/${t1.id}/`) && t1.audio_key.endsWith(".mp3") && t1.cover_key.startsWith(`tracks/${t1.id}/`) && t1.cover_key.endsWith(".jpg"), J(log.put));
  check("tải audio có giới hạn dung lượng + loại audio/", log.downloads[0][1].maxBytes > 1e6 && log.downloads[0][1].typePrefixes[0] === "audio/", J(log.downloads[0]));
  check("job chuyển done", svc.db.suno_jobs[0].status === "done");
  const again = await refreshAiMusicJob(d, "job1", U);
  check("làm mới lại job đã xong: không tạo bài trùng, không tải lại", again.status === "done" && svc.db.tracks.length === 2 && log.downloads.length === 4, J(again));
}
{
  const { d } = mk({ jobs: [job()] });
  check("người khác không làm mới được job của mình (→ null)", (await refreshAiMusicJob(d, "job1", OTHER)) === null);
  check("job không tồn tại → null", (await refreshAiMusicJob(d, "nope", U)) === null);
}
{
  const { d, svc, log } = mk({ jobs: [job()], taskResult: { code: 200, data: { state: "generating" } } });
  const v = await refreshAiMusicJob(d, "job1", U);
  check("đang tạo → pending, giữ nguyên, không tải gì", v.status === "pending" && v.stage === "generating" && svc.db.suno_jobs[0].status === "pending" && log.downloads.length === 0, J(v));
}
{
  const { d, svc } = mk({ jobs: [job({ created_at: new Date(NOW - 31 * 60_000).toISOString() })], taskResult: { code: 200, data: { state: "generating" } } });
  const v = await refreshAiMusicJob(d, "job1", U);
  check("quá 30 phút vẫn chưa xong → failed (timeout), có thông báo", v.status === "failed" && svc.db.suno_jobs[0].status === "failed" && /too long/i.test(v.error), J(v));
}
{
  const { d, svc } = mk({ jobs: [job()], taskResult: { code: 200, data: { status: "SENSITIVE_WORD_ERROR" } } });
  const v = await refreshAiMusicJob(d, "job1", U);
  check("kie.ai báo từ nhạy cảm → failed, thông báo hướng dẫn viết lại", v.status === "failed" && /rewording|content filter/i.test(v.error) && svc.db.suno_jobs[0].status === "failed", J(v));
  const again = await refreshAiMusicJob(d, "job1", U);
  check("hỏng rồi hỏi lại vẫn ra đúng lỗi đó (đọc từ DB)", again.status === "failed" && /content filter/i.test(again.error), J(again));
}
{
  const { d, svc, log } = mk({ jobs: [job()], claim: () => false });
  const v = await refreshAiMusicJob(d, "job1", U);
  check("nơi khác đang xử lý (claim thất bại) → pending, KHÔNG tải, KHÔNG tạo bài", v.status === "pending" && svc.db.tracks.length === 0 && log.downloads.length === 0, J(v));
}
{
  const { d } = mk({ jobs: [job({ provider_task_id: null })] });
  const v = await refreshAiMusicJob(d, "job1", U);
  check("job chưa có task id (vừa tạo) → pending 'starting', không gọi kie.ai", v.status === "pending" && v.stage === "starting");
}
{
  const { d, svc, log } = mk({ jobs: [job()], failDownload: (u) => u.endsWith("b.mp3") });
  const v = await refreshAiMusicJob(d, "job1", U);
  check("bài thứ 2 tải lỗi → KHÔNG tạo bài nào, dọn file bài 1 đã lên R2, job về pending (thử lại sau)", v.status === "pending" && svc.db.tracks.length === 0 && log.removed.length === log.put.length && log.put.length > 0 && svc.db.suno_jobs[0].status === "pending" && svc.db.suno_jobs[0].params.attempts === 1, J({ v, removed: log.removed, put: log.put }));
}
{
  const { d, svc } = mk({ jobs: [job({ params: { attempts: 2 } })], failPut: () => true });
  const v = await refreshAiMusicJob(d, "job1", U);
  check("lưu lỗi lần thứ 3 → failed save_failed (không thử mãi)", v.status === "failed" && /couldn't be saved/i.test(v.error) && svc.db.suno_jobs[0].status === "failed", J(v));
}
{
  const { d, svc, log } = mk({ jobs: [job()], failInsert: true });
  const v = await refreshAiMusicJob(d, "job1", U);
  check("DB chèn bài lỗi → dọn toàn bộ file đã lên R2, không có bài nửa vời", v.status === "pending" && svc.db.tracks.length === 0 && log.removed.length === log.put.length, J({ v, put: log.put.length, rem: log.removed.length }));
}
{
  const { d, svc } = mk({ jobs: [job()], failDownload: (u) => u.endsWith(".jpeg") });
  const v = await refreshAiMusicJob(d, "job1", U);
  check("ảnh bìa tải lỗi → bài vẫn tạo, cover_key null", v.status === "done" && svc.db.tracks.length === 2 && svc.db.tracks.every((t) => t.cover_key === null), J(v));
}
{
  const { d, svc } = mk({ jobs: [job()], taskResult: { code: 200, data: { state: "success", response: { data: [T("a"), T("b"), T("c")] } } } });
  const v = await refreshAiMusicJob(d, "job1", U);
  check("kie.ai trả nhiều hơn 2 bài → chỉ lưu tối đa 2", v.status === "done" && svc.db.tracks.length === 2);
}
{
  const { d } = mk({ jobs: [job({ id: "jobX", provider_task_id: "task_77" })] });
  check("callback: tìm job theo task id", (await findJobByTask(d, "task_77")) === "jobX" && (await findJobByTask(d, "other")) === null && (await findJobByTask(d, "")) === null);
}

// ── cover
const SONG = "323e4567-e89b-42d3-a456-426614174000";
{
  const { d, svc, log } = mk();
  const r = await startAiMusicJob(d, U, { mode: "cover", trackId: SONG, style: "acoustic", instrumental: false });
  const [input, , model] = log.created[0] ?? [];
  check("cover: gọi đúng model upload-and-cover, gửi link bài nguồn; nhãn theo tên bài", r.ok && model === "ai-music-api/upload-and-cover-audio" && input.upload_url === "https://r2.example/s.mp3" && svc.db.suno_jobs[0].prompt === "Stay (AI cover)", J({ r, input, model }));
  check("cover: link tạm không được lưu vào job", !J(svc.db.suno_jobs[0]).includes("r2.example"));
}
for (const [name, source] of [["bài không tồn tại", null], ["bài dài quá 8 phút", { title: "Long", lyrics: "", url: "https://r2.example/l.mp3", duration: 481 }]]) {
  const { d, svc, log } = mk({ source });
  const r = await startAiMusicJob(d, U, { mode: "cover", trackId: SONG, style: "acoustic", instrumental: false });
  check(`cover: ${name} → invalid, không tạo job, không gọi kie.ai`, !r.ok && r.code === "invalid" && svc.db.suno_jobs.length === 0 && log.created.length === 0, J(r));
}
{
  const { d } = mk({ jobs: [job({ params: { input: { mode: "cover" }, attempts: 0 } })], taskResult: { code: 200, data: { state: "fail", failCode: "501", failMsg: "x" } } });
  const v = await refreshAiMusicJob(d, "job1", U);
  check("cover bị nhà cung cấp từ chối → báo rõ là thử bài khác", v.status === "failed" && /try another song/i.test(v.error), J(v));
}

console.error = quiet;
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
