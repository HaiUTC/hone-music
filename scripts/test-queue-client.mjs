// Client gọi API hàng đợi thông minh với fetch GIẢ: phân loại lỗi, lọc dòng hỏng, không ném. Chạy: node scripts/test-queue-client.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { fetchSimilar, fetchMood } = await import("../src/lib/queue-client.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const T = (id) => ({ id, title: id, artist: "a", artistHref: "/artist/1", cover: null, src: `/s/${id}`, duration: 100 });
const resp = (status, body, text) => async () => ({ status, ok: status >= 200 && status < 300, json: async () => { if (text) throw new SyntaxError("not json"); return body; } });
const P = new URLSearchParams({ track: "x" });

let r = await fetchSimilar(P, resp(200, [T("a"), T("b")]));
check("200 → ok + các bài", r.ok && r.tracks.map((t) => t.id).join() === "a,b", J(r));
r = await fetchSimilar(P, resp(200, []));
check("200 mảng rỗng → ok, 0 bài (không phải lỗi)", r.ok && r.tracks.length === 0);
r = await fetchSimilar(P, resp(200, [T("a"), { id: "b" }, null, 5, { ...T("c"), src: "" }, { ...T("d"), title: 3 }]));
check("dòng hỏng / thiếu trường / src rỗng bị bỏ, dòng tốt giữ", r.ok && r.tracks.map((t) => t.id).join() === "a", J(r));
r = await fetchSimilar(P, resp(200, { not: "array" }));
check("200 nhưng không phải mảng → ok, 0 bài", r.ok && r.tracks.length === 0);
r = await fetchSimilar(P, resp(401, { error: "not_signed_in" }));
check("401 → signin", !r.ok && r.reason === "signin");
r = await fetchSimilar(P, resp(403, { error: "premium_required" }));
check("403 → premium", !r.ok && r.reason === "premium");
r = await fetchSimilar(P, resp(500, { error: "x" }));
check("500 → failed", !r.ok && r.reason === "failed" && /try again/i.test(r.message));
r = await fetchSimilar(P, async () => { throw new TypeError("network"); });
check("mạng lỗi (fetch ném) → failed, KHÔNG ném ra ngoài", !r.ok && r.reason === "failed");
r = await fetchSimilar(P, resp(200, null, true));
check("200 nhưng không phải JSON (proxy chuyển hướng về trang chủ HTML) → signin", !r.ok && r.reason === "signin");
r = await fetchMood({ prompt: "" }, resp(400, { error: "Type what you want to listen to" }));
check("400 → bad_request, giữ thông báo của server để hiện cho người dùng", !r.ok && r.reason === "bad_request" && r.message === "Type what you want to listen to", J(r));
r = await fetchMood({ prompt: "" }, resp(400, null, true));
check("400 không có thân JSON → bad_request với thông báo mặc định", !r.ok && r.reason === "bad_request" && r.message.length > 0);

// đúng URL / method / body
let seen;
const spy = async (url, init) => { seen = { url, init }; return { status: 200, ok: true, json: async () => [] }; };
await fetchSimilar(new URLSearchParams({ track: "x", limit: "10" }), spy);
check("similar: GET /api/queue/similar?… , no-store", seen.url === "/api/queue/similar?track=x&limit=10" && seen.init.cache === "no-store" && !seen.init.method, J(seen));
await fetchMood({ mood: "sad", length: 20 }, spy);
check("mood: POST /api/queue/mood, JSON body, content-type", seen.url === "/api/queue/mood" && seen.init.method === "POST" && seen.init.headers["content-type"] === "application/json" && seen.init.body === J({ mood: "sad", length: 20 }), J(seen));
await fetchMood({ prompt: "gym" }, spy);
check("mood (gõ tự do): body chỉ có prompt", seen.init.body === J({ prompt: "gym" }));
const ac = new AbortController();
await fetchMood({ mood: "sad" }, spy, ac.signal);
check("truyền AbortSignal xuống fetch", seen.init.signal === ac.signal);

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
