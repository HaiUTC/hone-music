// Chạy: node scripts/test-stream-worker.mjs (Node >= 22.18). Không mạng, không Cloudflare: bucket giả trong bộ nhớ.
import worker, { handleRequest, parseRange } from "../workers/stream/src/index.ts";
import { createStreamToken, signStreamToken } from "../src/use-cases/stream-token.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

const SECRET = "s".repeat(40);
const HOST = "https://stream-music.honetrade.com";
const NOW_MS = 1_800_000_000_000, NOW = NOW_MS / 1000;
const id = "11111111-1111-4111-8111-111111111111";
const key = `premium/tracks/${id}/22222222-2222-4222-8222-222222222222.mp3`;
const keyM4a = `premium/tracks/${id}/33333333-3333-4333-8333-333333333333.m4a`;
const emptyKey = `premium/tracks/${id}/44444444-4444-4444-8444-444444444444.mp3`;
const freeKey = `tracks/${id}/55555555-5555-4555-8555-555555555555.mp3`;

const DATA = new Uint8Array(1000).map((_, i) => i % 251);
const calls = { head: 0, get: 0, ranges: [] };
const objects = new Map([
  [key, { data: DATA, contentType: "audio/mpeg" }],
  [keyM4a, { data: DATA, contentType: undefined }], // không có content-type → suy ra từ đuôi
  [emptyKey, { data: new Uint8Array(0), contentType: "audio/mpeg" }],
  [freeKey, { data: DATA, contentType: "audio/mpeg" }], // không bao giờ được phục vụ dù có trong bucket
]);
const etag = (k) => `"etag-${k.slice(-8)}"`;
const BUCKET = {
  async head(k) { calls.head++; const o = objects.get(k); return o ? { size: o.data.length, httpEtag: etag(k), httpMetadata: o.contentType ? { contentType: o.contentType } : {} } : null; },
  async get(k, opts) {
    calls.get++; calls.ranges.push(opts?.range);
    const o = objects.get(k); if (!o) return null;
    const r = opts?.range; const start = r?.offset ?? 0; const end = r?.length === undefined ? o.data.length : start + r.length;
    const slice = o.data.slice(start, end);
    return { size: o.data.length, httpEtag: etag(k), httpMetadata: o.contentType ? { contentType: o.contentType } : {}, body: new Blob([slice]).stream() };
  },
};
const env = { BUCKET, STREAM_SIGNING_KEY: SECRET, ALLOWED_ORIGINS: "http://localhost:3000, https://music.honetrade.com" };

const tok = await createStreamToken(SECRET, key, NOW);
const urlFor = async (k, { exp, sig } = {}) => {
  const t = exp && sig ? { exp, sig } : await createStreamToken(SECRET, k, NOW);
  return `${HOST}/${k}?e=${t.exp}&s=${t.sig}`;
};
const call = async (url, init = {}, e = env, now = NOW_MS) => handleRequest(new Request(url, init), e, now);
const bytes = async (res) => new Uint8Array(await res.arrayBuffer());
const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const goodUrl = await urlFor(key);

// GET đầy đủ
let r = await call(goodUrl);
let b = await bytes(r);
check("GET token đúng → 200, đủ 1000 byte", r.status === 200 && eq(b, DATA));
check("200: Content-Type từ object, Content-Length, Accept-Ranges, ETag", r.headers.get("Content-Type") === "audio/mpeg" && r.headers.get("Content-Length") === "1000" && r.headers.get("Accept-Ranges") === "bytes" && r.headers.get("ETag") === etag(key));
check("200: Cache-Control private, no-store (+ nosniff)", r.headers.get("Cache-Control") === "private, no-store" && r.headers.get("X-Content-Type-Options") === "nosniff");
check("200: không có Content-Range", r.headers.get("Content-Range") === null);
r = await call(await urlFor(keyM4a));
check("object không có content-type → audio/mp4 theo đuôi .m4a", r.headers.get("Content-Type") === "audio/mp4" && (await bytes(r)).length === 1000);
check("export default.fetch dùng được như Worker thật", (await worker.fetch(new Request(goodUrl), env)).status === 200);

// Range
r = await call(goodUrl, { headers: { Range: "bytes=100-199" } }); b = await bytes(r);
check("Range 100-199 → 206, đúng 100 byte, đúng nội dung", r.status === 206 && eq(b, DATA.slice(100, 200)));
check("206: Content-Range bytes 100-199/1000, Content-Length 100", r.headers.get("Content-Range") === "bytes 100-199/1000" && r.headers.get("Content-Length") === "100");
r = await call(goodUrl, { headers: { Range: "bytes=0-" } }); b = await bytes(r);
check("Range 0- (trình duyệt hay gửi) → 206 cả file, Content-Range 0-999/1000", r.status === 206 && eq(b, DATA) && r.headers.get("Content-Range") === "bytes 0-999/1000");
r = await call(goodUrl, { headers: { Range: "bytes=900-" } }); b = await bytes(r);
check("Range 900- → 206 phần đuôi", r.status === 206 && eq(b, DATA.slice(900)) && r.headers.get("Content-Range") === "bytes 900-999/1000");
r = await call(goodUrl, { headers: { Range: "bytes=-50" } }); b = await bytes(r);
check("Range -50 (suffix) → 206 50 byte cuối", r.status === 206 && eq(b, DATA.slice(950)) && r.headers.get("Content-Range") === "bytes 950-999/1000");
r = await call(goodUrl, { headers: { Range: "bytes=-5000" } }); b = await bytes(r);
check("suffix lớn hơn file → kẹp, trả cả file 206", r.status === 206 && eq(b, DATA) && r.headers.get("Content-Range") === "bytes 0-999/1000");
r = await call(goodUrl, { headers: { Range: "bytes=990-5000" } }); b = await bytes(r);
check("end vượt quá file → kẹp về byte cuối", r.status === 206 && eq(b, DATA.slice(990)) && r.headers.get("Content-Range") === "bytes 990-999/1000");
r = await call(goodUrl, { headers: { Range: "bytes=5-5" } });
check("Range 1 byte (5-5)", r.status === 206 && (await bytes(r)).length === 1 && r.headers.get("Content-Range") === "bytes 5-5/1000");
r = await call(goodUrl, { headers: { Range: "bytes=1000-" } });
check("Range bắt đầu ≥ size → 416 + Content-Range: bytes */1000", r.status === 416 && r.headers.get("Content-Range") === "bytes */1000");
r = await call(goodUrl, { headers: { Range: "bytes=-0" } });
check("Range -0 → 416", r.status === 416);
for (const h of ["bytes=0-1,5-9", "items=0-5", "bytes=9-3", "bytes=abc", "bytes=-", "garbage", "bytes=0-99999999999999999999"]) {
  r = await call(goodUrl, { headers: { Range: h } });
  check(`Range không dùng được (${h}) → bỏ qua, 200 cả file`, r.status === 200 && (await bytes(r)).length === 1000);
}
r = await call(goodUrl, { headers: { Range: "bytes=0-9", "If-Range": etag(key) } });
check("If-Range khớp ETag → vẫn 206", r.status === 206 && (await bytes(r)).length === 10);
r = await call(goodUrl, { headers: { Range: "bytes=0-9", "If-Range": '"khac"' } });
check("If-Range không khớp ETag → bỏ Range, 200 cả file", r.status === 200 && (await bytes(r)).length === 1000);
check("parseRange: các trường hợp biên", parseRange("bytes=0-0", 1).end === 0 && parseRange("bytes=0-", 0).kind === "unsatisfiable" && parseRange(null, 10).kind === "none" && parseRange(" bytes=1-2 ", 10).kind === "range");
r = await call(await urlFor(emptyKey));
check("file rỗng, không Range → 200, 0 byte", r.status === 200 && r.headers.get("Content-Length") === "0" && (await bytes(r)).length === 0);
r = await call(await urlFor(emptyKey), { headers: { Range: "bytes=0-" } });
check("file rỗng + Range → 416", r.status === 416 && r.headers.get("Content-Range") === "bytes */0");

// HEAD
calls.get = 0;
r = await call(goodUrl, { method: "HEAD" });
check("HEAD → 200, không body, đủ header, không đọc nội dung từ bucket", r.status === 200 && (await bytes(r)).length === 0 && r.headers.get("Content-Length") === "1000" && r.headers.get("Accept-Ranges") === "bytes" && r.headers.get("Content-Type") === "audio/mpeg" && calls.get === 0);
r = await call(goodUrl, { method: "HEAD", headers: { Range: "bytes=10-19" } });
check("HEAD + Range → 206, Content-Range, không body", r.status === 206 && r.headers.get("Content-Range") === "bytes 10-19/1000" && r.headers.get("Content-Length") === "10" && (await bytes(r)).length === 0 && calls.get === 0);
r = await call(await urlFor(key, { exp: tok.exp, sig: "A".repeat(43) }), { method: "HEAD" });
check("HEAD với token sai → 403", r.status === 403);

// token
const sigOf = tok.sig, e = tok.exp;
const bad = [
  ["thiếu e và s", `${HOST}/${key}`],
  ["thiếu s", `${HOST}/${key}?e=${e}`],
  ["thiếu e", `${HOST}/${key}?s=${sigOf}`],
  ["sig sai", `${HOST}/${key}?e=${e}&s=${"A".repeat(43)}`],
  ["sig rác", `${HOST}/${key}?e=${e}&s=!!!`],
  ["sửa exp để kéo dài hạn", `${HOST}/${key}?e=${e + 99999}&s=${sigOf}`],
  ["exp không phải số", `${HOST}/${key}?e=abc&s=${sigOf}`],
  ["token của key khác (m4a)", `${HOST}/${keyM4a}?e=${e}&s=${sigOf}`],
];
for (const [name, u] of bad) { r = await call(u); check(`token ${name} → 403`, r.status === 403); }
const expired = await urlFor(key, { exp: Math.floor(NOW) + 3600, sig: await signStreamToken(SECRET, key, Math.floor(NOW) + 3600) });
r = await call(expired, {}, env, NOW_MS + 3600 * 1000 + 1);
check("token hết hạn → 403", r.status === 403);
r = await call(expired, {}, env, NOW_MS + 3599 * 1000);
check("token còn 1 giây → 200", r.status === 200);
const wrongSecret = await createStreamToken("x".repeat(40), key, NOW);
r = await call(`${HOST}/${key}?e=${wrongSecret.exp}&s=${wrongSecret.sig}`);
check("token ký bằng secret khác → 403", r.status === 403);
const errBody = await (await call(bad[3][1])).json();
check("lỗi 403 là JSON, không lộ lý do chi tiết", errBody.error === "forbidden" && Object.keys(errBody).length === 1);
r = await call(bad[3][1]); const text = await r.text();
check("response lỗi không chứa token", !text.includes(sigOf));
check("không dò được key tồn tại: token sai + key có / không có trong bucket đều 403", (await call(`${HOST}/premium/tracks/${id}/66666666-6666-4666-8666-666666666666.mp3?e=${e}&s=${"A".repeat(43)}`)).status === 403 && (await call(bad[3][1])).status === 403);
check("secret của Worker thiếu / ngắn → 500 server_misconfigured (không bao giờ cho qua)", (await call(goodUrl, {}, { ...env, STREAM_SIGNING_KEY: "" })).status === 500 && (await call(goodUrl, {}, { ...env, STREAM_SIGNING_KEY: "short" })).status === 500 && (await call(goodUrl, {}, { ...env, STREAM_SIGNING_KEY: undefined })).status === 500);

// key sai mẫu
const badKeys = [
  freeKey, // key free (bucket public), dù token đúng
  `premium/tracks/${id}/../../tracks/${id}/x.mp3`, `premium/tracks/${id}/x.mp3`, `premium/tracks/${id}/55555555-5555-4555-8555-555555555555.exe`,
  `premium/tracks/${id}/55555555-5555-4555-8555-555555555555.mp3/extra`, `premium/tracks/not-a-uuid/55555555-5555-4555-8555-555555555555.mp3`, "premium/", "", "favicon.ico",
];
for (const k of badKeys) {
  // ký token HỢP LỆ cho chính key sai mẫu để chắc chắn Worker chặn theo mẫu chứ không chỉ nhờ chữ ký
  const t = await createStreamToken(SECRET, k || "x", NOW);
  const raw = `${HOST}/${k}?e=${t.exp}&s=${t.sig}`;
  r = await call(raw);
  check(`key sai mẫu (${k || "/"}) dù token đúng → 404`, r.status === 404, String(r.status));
}
r = await call(`${HOST}/premium/tracks/${id}/%2e%2e/${id}/x.mp3?e=${e}&s=${sigOf}`);
check("path %2e%2e → 404", r.status === 404);
r = await call(`${HOST}/premium%2Ftracks%2F${id}%2F22222222-2222-4222-8222-222222222222.mp3?e=${e}&s=${sigOf}`);
check("%2F mã hoá dấu / vẫn qua mẫu + token (key sau decode đúng) → 200", r.status === 200);
r = await call(`${HOST}/%E0%A4%A?e=${e}&s=${sigOf}`);
check("percent-encoding hỏng → 404 (không throw)", r.status === 404);
const missing = `premium/tracks/${id}/77777777-7777-4777-8777-777777777777.mp3`;
r = await call(await urlFor(missing));
check("key đúng mẫu + token đúng nhưng không có trong bucket → 404", r.status === 404);

// CORS
const O = "http://localhost:3000";
r = await call(goodUrl, { method: "OPTIONS", headers: { Origin: O, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "range" } });
check("OPTIONS origin cho phép → 204 + ACAO đúng origin + Vary: Origin", r.status === 204 && r.headers.get("Access-Control-Allow-Origin") === O && r.headers.get("Vary") === "Origin");
check("preflight: cho phép GET/HEAD/OPTIONS + header Range, có Max-Age", /GET/.test(r.headers.get("Access-Control-Allow-Methods")) && /HEAD/.test(r.headers.get("Access-Control-Allow-Methods")) && /Range/i.test(r.headers.get("Access-Control-Allow-Headers")) && Number(r.headers.get("Access-Control-Max-Age")) > 0);
check("preflight: expose Content-Range, Accept-Ranges, Content-Length", ["Content-Range", "Accept-Ranges", "Content-Length"].every((h) => r.headers.get("Access-Control-Expose-Headers").includes(h)));
r = await call(goodUrl, { method: "OPTIONS", headers: { Origin: "https://music.honetrade.com" } });
check("origin thứ 2 trong danh sách (có khoảng trắng sau dấu phẩy) → được phép", r.status === 204 && r.headers.get("Access-Control-Allow-Origin") === "https://music.honetrade.com");
r = await call(goodUrl, { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
check("OPTIONS origin lạ → 403, không có ACAO", r.status === 403 && r.headers.get("Access-Control-Allow-Origin") === null);
check("origin gần giống (http vs https / thêm đuôi / subdomain) → không được phép", (await Promise.all(["http://music.honetrade.com", "https://music.honetrade.com.evil.com", "https://x.music.honetrade.com", "http://localhost:3000/", "null"].map((o) => call(goodUrl, { method: "OPTIONS", headers: { Origin: o } })))).every((x) => x.status === 403));
r = await call(goodUrl, { method: "OPTIONS" });
check("OPTIONS không có Origin → 204 không ACAO", r.status === 204 && r.headers.get("Access-Control-Allow-Origin") === null);
r = await call(goodUrl, { headers: { Origin: O, Range: "bytes=0-9" } });
check("GET origin cho phép → ACAO + Expose-Headers + Vary trên 206", r.status === 206 && r.headers.get("Access-Control-Allow-Origin") === O && r.headers.get("Access-Control-Expose-Headers").includes("Content-Range") && r.headers.get("Vary") === "Origin");
r = await call(goodUrl, { headers: { Origin: "https://evil.example" } });
check("GET origin lạ → vẫn phát (token là xác thực) nhưng KHÔNG có ACAO (trình duyệt tự chặn đọc)", r.status === 200 && r.headers.get("Access-Control-Allow-Origin") === null && r.headers.get("Vary") === "Origin");
r = await call(bad[3][1], { headers: { Origin: O } });
check("403 cũng có ACAO cho origin hợp lệ (client đọc được lỗi) + Vary", r.status === 403 && r.headers.get("Access-Control-Allow-Origin") === O && r.headers.get("Vary") === "Origin");
r = await call(await urlFor(missing), { headers: { Origin: O } });
check("404 cũng có ACAO", r.status === 404 && r.headers.get("Access-Control-Allow-Origin") === O);
r = await call(goodUrl, { headers: { Range: "bytes=5000-", Origin: O } });
check("416 cũng có ACAO", r.status === 416 && r.headers.get("Access-Control-Allow-Origin") === O);
check("ALLOWED_ORIGINS thiếu → không origin nào được phép (không ném lỗi)", (await call(goodUrl, { method: "OPTIONS", headers: { Origin: O } }, { ...env, ALLOWED_ORIGINS: undefined })).status === 403);

// method
for (const m of ["POST", "PUT", "DELETE", "PATCH"]) { r = await call(goodUrl, { method: m, body: m === "DELETE" ? undefined : "x" }); check(`${m} → 405 + Allow`, r.status === 405 && /GET/.test(r.headers.get("Allow"))); }

// bucket
calls.head = calls.get = 0; calls.ranges.length = 0;
await call(`${HOST}/${key}?e=${e}&s=${"A".repeat(43)}`); await call(`${HOST}/${freeKey}?e=${e}&s=${sigOf}`);
check("token sai / key sai mẫu → không chạm bucket", calls.head === 0 && calls.get === 0);
await call(goodUrl, { headers: { Range: "bytes=10-19" } });
check("Range → bucket nhận { offset, length } đúng", calls.ranges.at(-1)?.offset === 10 && calls.ranges.at(-1)?.length === 10);
await call(goodUrl);
check("không Range → bucket.get không kèm range", calls.ranges.at(-1) === undefined);
check("secret không bị log: handler không gọi console", await (async () => { const c = console.log; let logged = false; console.log = () => { logged = true; }; try { await call(goodUrl); await call(bad[3][1]); } finally { console.log = c; } return !logged; })());

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
