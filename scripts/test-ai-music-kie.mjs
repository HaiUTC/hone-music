// Chuẩn hoá phản hồi kie.ai (recordInfo + callback) + chữ ký webhook (thuần). Chạy: node scripts/test-ai-music-kie.mjs
import "./lib/ts-alias.mjs";
import { createHmac } from "node:crypto";
const { normalizeKieTask, verifyKieSignature, callbackTaskId } = await import("../src/use-cases/ai-music/kie-task.ts");
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const T = (id, extra = {}) => ({ id, audio_url: `https://cdn.example.com/${id}.mp3`, stream_audio_url: "https://s.example.com/x", image_url: `https://cdn.example.com/${id}.jpeg`, title: `Song ${id}`, duration: 198.44, tags: "rock", ...extra });

// callback
let r = normalizeKieTask({ code: 200, msg: "ok", data: { callbackType: "complete", task_id: "t1", data: [T("a"), T("b")] } });
check("callback complete 2 bài → ready, đủ trường", r.state === "ready" && r.tracks.length === 2 && r.tracks[0].title === "Song a" && r.tracks[0].duration === 198.44 && r.tracks[0].imageUrl === "https://cdn.example.com/a.jpeg", J(r));
check("callback text / first → pending (chưa tin, chờ complete)", normalizeKieTask({ code: 200, data: { callbackType: "first", task_id: "t", data: [T("a")] } }).state === "pending" && normalizeKieTask({ code: 200, data: { callbackType: "text", data: [] } }).state === "pending");
r = normalizeKieTask({ code: 400, msg: "Audio generation failed", data: { callbackType: "complete", task_id: "t" } });
check("callback lỗi (code ≠ 200, không có data.data) → failed", r.state === "failed" && r.reason === "generate_failed", J(r));
check("callback complete nhưng không có bài nào → failed no_audio", normalizeKieTask({ code: 200, data: { callbackType: "complete", data: [] } }).reason === "no_audio");

// recordInfo chung
check("state waiting / queuing / generating → pending", ["waiting", "queuing", "generating"].every((s) => normalizeKieTask({ code: 200, data: { state: s } }).state === "pending"));
r = normalizeKieTask({ code: 200, data: { state: "success", resultJson: J([T("c")]) } });
check("state success + resultJson là MẢNG bài → ready", r.state === "ready" && r.tracks[0].providerId === "c", J(r));
r = normalizeKieTask({ code: 200, data: { state: "success", resultJson: J({ data: [T("d")] }) } });
check("resultJson dạng { data: [...] } → ready", r.state === "ready" && r.tracks[0].providerId === "d", J(r));
r = normalizeKieTask({ code: 200, data: { state: "success", response: { data: [T("e"), T("f")] } } });
check("state success + response.data[] → ready (2 bài)", r.state === "ready" && r.tracks.length === 2, J(r));
r = normalizeKieTask({ code: 200, data: { status: "SUCCESS", response: { sunoData: [{ id: "g", audioUrl: "https://cdn.example.com/g.mp3", imageUrl: "https://cdn.example.com/g.jpg", title: "G", duration: 100 }] } } });
check("dạng Suno cũ (status SUCCESS + sunoData camelCase) → ready", r.state === "ready" && r.tracks[0].audioUrl.endsWith("g.mp3") && r.tracks[0].imageUrl.endsWith("g.jpg"), J(r));
check("success nhưng resultJson rỗng / hỏng → failed no_audio (không giả vờ thành công)", normalizeKieTask({ code: 200, data: { state: "success", resultJson: "{not json" } }).reason === "no_audio" && normalizeKieTask({ code: 200, data: { state: "success" } }).reason === "no_audio");
r = normalizeKieTask({ code: 200, data: { state: "fail", failCode: "500", failMsg: "boom" } });
check("state fail → failed, giữ failCode + failMsg", r.state === "failed" && r.reason === "500" && r.message === "boom", J(r));
check("status SENSITIVE_WORD_ERROR → failed reason sensitive", normalizeKieTask({ code: 200, data: { status: "SENSITIVE_WORD_ERROR" } }).reason === "sensitive");
check("status GENERATE_AUDIO_FAILED → failed", normalizeKieTask({ code: 200, data: { status: "GENERATE_AUDIO_FAILED" } }).state === "failed");
check("status TEXT_SUCCESS / FIRST_SUCCESS / PENDING → pending (chỉ SUCCESS mới xong)", ["TEXT_SUCCESS", "FIRST_SUCCESS", "PENDING"].every((s) => normalizeKieTask({ code: 200, data: { status: s, response: { sunoData: [{ id: "x", audioUrl: "https://c.example.com/x.mp3" }] } } }).state === "pending"));
check("lỗi tầng ngoài (401 / 422, không có data) → failed provider_error", normalizeKieTask({ code: 401, msg: "bad key" }).reason === "provider_error" && normalizeKieTask({ code: 422, msg: "no task" }).state === "failed");

// an toàn
r = normalizeKieTask({ code: 200, data: { callbackType: "complete", data: [T("h", { audio_url: "http://evil.example.com/a.mp3" }), T("i", { audio_url: "file:///etc/passwd" }), T("j")] } });
check("URL không phải https bị loại (không tải http: / file:)", r.state === "ready" && r.tracks.length === 1 && r.tracks[0].providerId === "j", J(r));
r = normalizeKieTask({ code: 200, data: { callbackType: "complete", data: [T("k", { image_url: "javascript:alert(1)" })] } });
check("ảnh bìa không https → null, bài vẫn ra", r.state === "ready" && r.tracks[0].imageUrl === null, J(r));
check("rác (null / chuỗi / mảng / số) không ném, hiểu là pending", [null, "x", [], 7, undefined].every((v) => normalizeKieTask(v).state === "pending"));
check("bài chưa có audio_url (giai đoạn text) bị bỏ", normalizeKieTask({ code: 200, data: { state: "success", response: { data: [{ id: "z", audio_url: "" }] } } }).reason === "no_audio");

// task id callback
check("callbackTaskId đọc task_id (Suno) và taskId", callbackTaskId({ data: { task_id: "abc" } }) === "abc" && callbackTaskId({ data: { taskId: "def" } }) === "def" && callbackTaskId(null) === "");

// chữ ký
const key = "k".repeat(32), taskId = "task_1", ts = "1800000000";
const sig = createHmac("sha256", key).update(`${taskId}.${ts}`).digest("base64");
const base = { taskId, timestamp: ts, signature: sig, key, nowSec: 1800000100 };
check("chữ ký đúng → hợp lệ", verifyKieSignature(base) === true);
check("sai khoá → từ chối", verifyKieSignature({ ...base, key: "x".repeat(32) }) === false);
check("sai taskId → từ chối", verifyKieSignature({ ...base, taskId: "task_2" }) === false);
check("sai timestamp → từ chối", verifyKieSignature({ ...base, timestamp: "1800000001" }) === false);
check("chữ ký rác / rỗng / thiếu header → từ chối, không ném", ["", "###", "AAAA"].every((s) => verifyKieSignature({ ...base, signature: s }) === false) && verifyKieSignature({ ...base, timestamp: null }) === false && verifyKieSignature({ ...base, signature: null }) === false);
check("timestamp quá cũ (chống phát lại) → từ chối", verifyKieSignature({ ...base, nowSec: 1800000000 + 601 }) === false);
check("timestamp trong dung sai → hợp lệ", verifyKieSignature({ ...base, nowSec: 1800000000 + 599 }) === true);
check("timestamp không phải số → từ chối", verifyKieSignature({ ...base, timestamp: "abc" }) === false);

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
