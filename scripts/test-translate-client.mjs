// Client dịch lyrics với fetch GIẢ: phân loại lỗi, không bao giờ nhận bản dịch hỏng, không ném. Chạy: node scripts/test-translate-client.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { fetchTranslation } = await import("../src/lib/translate-client.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const resp = (status, body, text) => async () => ({ status, ok: status >= 200 && status < 300, json: async () => { if (text) throw new SyntaxError("x"); return body; } });
const U = "123e4567-e89b-42d3-a456-426614174000";

let r = await fetchTranslation(U, "en", resp(200, { lines: ["a", "", "b"], cached: true }));
check("200 → ok + lines + cached", r.ok && J(r.lines) === J(["a", "", "b"]) && r.cached === true, J(r));
r = await fetchTranslation(U, "en", resp(200, { lines: ["a"] }));
check("200 không có cờ cached → cached=false", r.ok && r.cached === false);
r = await fetchTranslation(U, "en", resp(200, { lines: ["a", 5] }));
check("lines có phần tử không phải chuỗi → failed (không hiện bản dịch hỏng)", !r.ok && r.reason === "failed");
r = await fetchTranslation(U, "en", resp(200, { lines: "x" }));
check("lines không phải mảng → failed", !r.ok && r.reason === "failed");
r = await fetchTranslation(U, "en", resp(200, {}));
check("thiếu lines → failed", !r.ok && r.reason === "failed");
r = await fetchTranslation(U, "en", resp(200, null, true));
check("200 nhưng không phải JSON (proxy chuyển hướng HTML) → signin", !r.ok && r.reason === "signin");
check("401 → signin", (await fetchTranslation(U, "en", resp(401, {}))).reason === "signin");
check("403 → premium", (await fetchTranslation(U, "en", resp(403, {}))).reason === "premium");
check("404 và 422 → no_lyrics", (await fetchTranslation(U, "en", resp(404, {}))).reason === "no_lyrics" && (await fetchTranslation(U, "en", resp(422, {}))).reason === "no_lyrics");
check("502 / 500 → failed", (await fetchTranslation(U, "en", resp(502, {}))).reason === "failed" && (await fetchTranslation(U, "en", resp(500, {}))).reason === "failed");
check("400 → failed (lỗi của chính app, không đổ cho người dùng)", (await fetchTranslation(U, "en", resp(400, {}))).reason === "failed");
r = await fetchTranslation(U, "en", async () => { throw new TypeError("network"); });
check("mạng lỗi → failed, KHÔNG ném", !r.ok && r.reason === "failed");
check("mọi lỗi đều có thông báo", (await Promise.all([401, 403, 404, 502].map((s) => fetchTranslation(U, "en", resp(s, {}))))).every((x) => !x.ok && x.message.length > 0));
let seen; const ac = new AbortController();
await fetchTranslation(U, "ja", async (url, init) => { seen = { url, init }; return { status: 200, ok: true, json: async () => ({ lines: [] }) }; }, ac.signal);
check("POST /api/lyrics/translate, JSON {trackId, lang}, no-store, truyền signal", seen.url === "/api/lyrics/translate" && seen.init.method === "POST" && seen.init.headers["content-type"] === "application/json" && seen.init.body === J({ trackId: U, lang: "ja" }) && seen.init.cache === "no-store" && seen.init.signal === ac.signal, J(seen));

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
