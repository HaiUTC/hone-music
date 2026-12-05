// Client AI (src/infra/ai.ts) với fetch GIẢ: không gọi mạng. Chạy: node scripts/test-ai-client.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const ai = await import("../src/infra/ai.ts");
const { EMBED_DIM } = await import("../src/use-cases/ai-constants.ts");
const { aiConfigured, aiUrl, aiModels, embed, chat, chatJson, AiError, aiTuning } = ai;

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const KEY = "sk-secret-do-not-leak";
const setEnv = (o = {}) => Object.assign(process.env, { AI_BASE_URL: "https://gw.example.test", AI_API_KEY: KEY, AI_EMBED_MODEL: "text-embedding-3-small", AI_CHAT_MODEL: "chat-x" }, o);
const clearEnv = () => ["AI_BASE_URL", "AI_API_KEY", "AI_EMBED_MODEL", "AI_CHAT_MODEL"].forEach((k) => delete process.env[k]);
aiTuning.backoffMs = 1; aiTuning.maxRetryAfterMs = 20;

const vec = (seed) => Array.from({ length: EMBED_DIM }, (_, i) => (i === 0 ? seed : 0));
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const embedResp = (inputs, order) => json({ data: (order ?? inputs.map((_, i) => i)).map((i) => ({ index: i, embedding: vec(Number(inputs[i].replace(/\D/g, "")) || 0) })) });
const chatResp = (content) => json({ choices: [{ message: { role: "assistant", content } }] });

/** Cài fetch giả chạy theo kịch bản (mảng hàm (url, init) → Response); ghi lại mọi lời gọi. */
const calls = [];
const script = (...steps) => { calls.length = 0; let i = 0; globalThis.fetch = async (url, init) => { const body = JSON.parse(init.body); calls.push({ url, init, body }); const s = steps[Math.min(i++, steps.length - 1)]; return typeof s === "function" ? s(url, init, body) : s.clone(); }; }; // Response chỉ đọc được 1 lần → clone cho mỗi lời gọi
const fail = async (p) => { try { await p; return null; } catch (e) { return e; } };

// ── cấu hình
clearEnv();
check("chưa có biến nào → aiConfigured false", aiConfigured() === false);
for (const k of ["AI_BASE_URL", "AI_API_KEY", "AI_EMBED_MODEL", "AI_CHAT_MODEL"]) { setEnv(); delete process.env[k]; check(`thiếu ${k} → aiConfigured false`, aiConfigured() === false); }
setEnv();
check("đủ 4 biến → aiConfigured true; aiModels đúng", aiConfigured() === true && aiModels().embed === "text-embedding-3-small" && aiModels().chat === "chat-x");
check("biến toàn khoảng trắng coi như thiếu", (setEnv({ AI_API_KEY: "   " }), aiConfigured() === false));
setEnv();
check("aiUrl: base không /v1", aiUrl("https://api.apiqik.com", "embeddings") === "https://api.apiqik.com/v1/embeddings");
check("aiUrl: base có /v1 cuối", aiUrl("https://api.openai.com/v1", "embeddings") === "https://api.openai.com/v1/embeddings");
check("aiUrl: dấu / cuối (cả sau /v1)", aiUrl("https://x.test/", "chat/completions") === "https://x.test/v1/chat/completions" && aiUrl("https://x.test/v1/", "chat/completions") === "https://x.test/v1/chat/completions");
check("aiUrl: giữ tiền tố đường dẫn của gateway", aiUrl("https://x.test/openai/v1", "embeddings") === "https://x.test/openai/v1/embeddings");
check("aiUrl: khoảng trắng + /V1 hoa", aiUrl("  https://x.test/V1  ", "embeddings") === "https://x.test/v1/embeddings");

// ── chưa cấu hình: không gọi mạng
clearEnv(); script(chatResp("x"));
let e = await fail(embed(["a"]));
check("embed khi chưa cấu hình → AiError not_configured, không gọi fetch", e instanceof AiError && e.kind === "not_configured" && calls.length === 0);
e = await fail(chat({ system: "s", user: "u" }));
check("chat khi chưa cấu hình → not_configured", e instanceof AiError && e.kind === "not_configured" && calls.length === 0);
setEnv();

// ── embed: URL / header / body
script((_u, _i, b) => embedResp(b.input));
let r = await embed(["  bài 7  "]);
check("embed: POST tới /v1/embeddings của gateway", calls[0].url === "https://gw.example.test/v1/embeddings" && calls[0].init.method === "POST");
check("embed: header Authorization Bearer + JSON", calls[0].init.headers.Authorization === `Bearer ${KEY}` && calls[0].init.headers["Content-Type"] === "application/json");
check("embed: body model + input (đã trim) + dimensions 1536 cho text-embedding-3", calls[0].body.model === "text-embedding-3-small" && calls[0].body.input[0] === "bài 7" && calls[0].body.dimensions === EMBED_DIM);
check("embed: trả đúng vector", r.length === 1 && r[0].length === EMBED_DIM && r[0][0] === 7);
setEnv({ AI_EMBED_MODEL: "text-embedding-ada-002" }); script((_u, _i, b) => embedResp(b.input));
await embed(["a1"]);
check("embed: model không phải text-embedding-3 → KHÔNG gửi dimensions", !("dimensions" in calls[0].body));
setEnv();
script((_u, _i, b) => embedResp(b.input));
check("embed([]) → [] không gọi mạng", (await embed([])).length === 0 && calls.length === 0);
e = await fail(embed(["a", "  "]));
check("embed: văn bản rỗng → bad_request, không gọi mạng", e?.kind === "bad_request" && calls.length === 0);

// ── chia lô + thứ tự theo index
const many = Array.from({ length: 70 }, (_, i) => `t${i + 1}`);
script((_u, _i, b) => embedResp(b.input, b.input.map((_, i) => b.input.length - 1 - i))); // phản hồi đảo ngược thứ tự
r = await embed(many);
check("embed: 70 văn bản → 3 lô (32 + 32 + 6)", calls.length === 3 && calls.map((c) => c.body.input.length).join() === "32,32,6");
check("embed: phản hồi đảo thứ tự vẫn trả đúng thứ tự đầu vào (sắp theo index)", r.length === 70 && r.every((v, i) => v[0] === i + 1));

// ── kiểm tra phản hồi
script(json({ data: [{ index: 0, embedding: [1, 2, 3] }] }));
e = await fail(embed(["a"]));
check("embed: sai số chiều → bad_response nêu rõ 1536", e?.kind === "bad_response" && e.message.includes(String(EMBED_DIM)) && e.message.includes("3 dimensions"), e?.message);
script(json({ data: [] }));
check("embed: thiếu vector → bad_response", (await fail(embed(["a"])))?.kind === "bad_response");
script(json({ data: [{ index: 5, embedding: vec(1) }] }));
check("embed: index lạ → bad_response", (await fail(embed(["a"])))?.kind === "bad_response");
script(json({ data: [{ index: 0, embedding: "abc" }] }));
check("embed: vector hỏng → bad_response", (await fail(embed(["a"])))?.kind === "bad_response");
script(new Response("<html>oops</html>", { status: 200 }));
check("embed: phản hồi không phải JSON → bad_response", (await fail(embed(["a"])))?.kind === "bad_response");

// ── retry
script(json({ error: { message: "slow down" } }, 429), (_u, _i, b) => embedResp(b.input));
r = await embed(["a1"]);
check("429 rồi thành công → thử lại, tổng 2 lời gọi", calls.length === 2 && r.length === 1);
script(json({}, 500), json({}, 503), (_u, _i, b) => embedResp(b.input));
r = await embed(["a1"]);
check("5xx hai lần rồi thành công → 3 lời gọi", calls.length === 3 && r.length === 1);
script(json({}, 500));
e = await fail(embed(["a1"]));
check("5xx mãi → dừng sau 1 + 2 lần thử lại, AiError upstream", calls.length === 3 && e?.kind === "upstream" && e.status === 500);
script(json({}, 429, { "retry-after": "0.001" }));
e = await fail(embed(["a1"]));
check("429 mãi → rate_limited, 3 lời gọi", calls.length === 3 && e?.kind === "rate_limited");
script(json({ error: { message: "bad key" } }, 401));
e = await fail(embed(["a1"]));
check("401 → KHÔNG retry (1 lời gọi), bad_request", calls.length === 1 && e?.kind === "bad_request" && e.status === 401);
script(json({ error: { message: "bad input" } }, 400));
check("400 → KHÔNG retry", (await fail(embed(["a1"])))?.kind === "bad_request" && calls.length === 1);
script(() => { throw new TypeError("fetch failed"); }, (_u, _i, b) => embedResp(b.input));
r = await embed(["a1"]);
check("lỗi mạng rồi thành công → retry", calls.length === 2 && r.length === 1);
script(() => { throw new TypeError("fetch failed"); });
check("lỗi mạng mãi → upstream sau 3 lần", (await fail(embed(["a1"])))?.kind === "upstream" && calls.length === 3);
script(json({}, 500), (_u, _i, b) => embedResp(b.input));
await embed(["a1"], { maxRetries: 0 }).catch(() => {});
check("maxRetries: 0 → không thử lại", calls.length === 1);

// ── timeout
globalThis.fetch = (url, init) => new Promise((_, rej) => init.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
const t0 = Date.now();
e = await fail(embed(["a1"], { timeoutMs: 30 }));
check("treo quá thời hạn → AiError timeout, không thử lại", e?.kind === "timeout" && Date.now() - t0 < 1000, `${e?.kind} ${Date.now() - t0}ms`);

// ── dimensions bị gateway từ chối
script(json({ error: { message: "Unknown parameter: dimensions" } }, 400), (_u, _i, b) => embedResp(b.input), (_u, _i, b) => embedResp(b.input));
r = await embed(["a1"]);
check("gateway từ chối `dimensions` → gửi lại không có nó", calls.length === 2 && "dimensions" in calls[0].body && !("dimensions" in calls[1].body) && r.length === 1);
r = await embed(["a2"]);
check("lần sau nhớ: không gửi dimensions nữa", calls.length === 3 && !("dimensions" in calls[2].body));
setEnv({ AI_EMBED_MODEL: "text-embedding-3-large" });
script((_u, _i, b) => embedResp(b.input));
await embed(["a3"]);
check("model khác vẫn gửi dimensions", "dimensions" in calls[0].body);
setEnv();

// ── chat
script(chatResp("xin chào"));
let c = await chat({ system: "SYS", user: "USER" });
check("chat: POST /v1/chat/completions, model + messages + max_tokens mặc định 2000", calls[0].url === "https://gw.example.test/v1/chat/completions" && calls[0].body.model === "chat-x" && calls[0].body.max_tokens === 2000 && calls[0].body.messages[0].role === "system" && calls[0].body.messages[1].content === "USER");
check("chat: KHÔNG gửi temperature / response_format", !("temperature" in calls[0].body) && !("response_format" in calls[0].body));
check("chat: trả nội dung", c === "xin chào");
script(chatResp("x"));
await chat({ system: "s", user: "u", maxTokens: 123 });
check("chat: maxTokens tuỳ chọn", calls[0].body.max_tokens === 123);
script(json({ error: { message: "Unsupported parameter: 'max_tokens' is not supported with this model. Use 'max_completion_tokens' instead." } }, 400), chatResp("ok"));
c = await chat({ system: "s", user: "u", maxTokens: 500 });
check("400 báo max_completion_tokens → gửi lại với tham số đó", c === "ok" && calls.length === 2 && !("max_tokens" in calls[1].body) && calls[1].body.max_completion_tokens === 500);
script(json({ choices: [{ message: { content: [{ type: "text", text: "a" }, { type: "text", text: "b" }] } }] }));
check("chat: nội dung dạng mảng phần → nối lại", (await chat({ system: "s", user: "u" })) === "ab");
script(chatResp(""));
check("chat: nội dung rỗng → bad_response", (await fail(chat({ system: "s", user: "u" })))?.kind === "bad_response");
script(json({ choices: [] }));
check("chat: không có choices → bad_response", (await fail(chat({ system: "s", user: "u" })))?.kind === "bad_response");
script(json({}, 503), chatResp("ok"));
check("chat: 503 rồi ok → retry", (await chat({ system: "s", user: "u" })) === "ok" && calls.length === 2);

// ── chatJson
const need = (raw) => (raw && typeof raw === "object" && typeof raw.a === "number" ? raw : null);
script(chatResp('```json\n{"a":1,}\n```'));
check("chatJson: bọc code fence + dấu phẩy thừa → parse được", (await chatJson({ system: "s", user: "u" }, need)).a === 1 && calls.length === 1);
script(chatResp("không phải json"), chatResp('{"a":2}'));
let jv = await chatJson({ system: "s", user: "u" }, need);
check("chatJson: lần 1 rác → thử lại đúng 1 lần, lần 2 có nhắc chỉ trả JSON", jv.a === 2 && calls.length === 2 && calls[1].body.messages[1].content.includes("ONLY the JSON") && !calls[0].body.messages[1].content.includes("ONLY the JSON"));
script(chatResp('{"b":1}'), chatResp('{"a":3}'));
check("chatJson: validate trả null coi như rác → thử lại", (await chatJson({ system: "s", user: "u" }, need)).a === 3 && calls.length === 2);
script(chatResp("rác"));
e = await fail(chatJson({ system: "s", user: "u" }, need));
check("chatJson: hai lần đều rác → AiError bad_response, đúng 2 lời gọi", e?.kind === "bad_response" && calls.length === 2);
script(json({}, 401));
e = await fail(chatJson({ system: "s", user: "u" }, need));
check("chatJson: lỗi mạng / 4xx không bị nuốt thành lần thử lại JSON", e?.kind === "bad_request" && calls.length === 1);

// ── bí mật
script(json({ error: { message: `key ${KEY} invalid; input was: LYRIC-TEXT-SECRET` } }, 401));
e = await fail(embed(["LYRIC-TEXT-SECRET"]));
check("message lỗi không chứa key, không chứa nội dung gửi / phản hồi", e && !e.message.includes(KEY) && !e.message.includes("LYRIC-TEXT-SECRET") && !String(e.stack).includes(KEY));
script(() => { throw new TypeError(`connect failed for Bearer ${KEY}`); });
e = await fail(embed(["a1"], { maxRetries: 0 }));
check("lỗi mạng: message không lộ chuỗi lỗi gốc (có thể chứa key)", e && !e.message.includes(KEY));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
