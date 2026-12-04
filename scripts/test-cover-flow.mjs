// Luồng ảnh bìa playlist trên R2 thật + server thật. Cần server chạy ở $BASE (mặc định :3100).
// Chạy: node --env-file=.env.local scripts/test-cover-flow.mjs
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const r2 = new S3Client({ region: "auto", endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });
const tag = Date.now();
const CC = "public, max-age=31536000, immutable";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
// PNG 1x1
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

const ids = { users: [], keys: [] };
const login = async (u) => {
  const jar = {};
  const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l) => l.forEach((c) => (jar[c.name] = c.value)) } });
  await sb.auth.signInWithPassword({ email: u.email, password: "Test-cv-9!x" });
  return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
};
const post = (cookie, body) => fetch(`${base}/api/upload-url`, { method: "POST", redirect: "manual", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });

try {
  const mk = async (l) => { const u = (await svc.auth.admin.createUser({ email: `cv-${l}-${tag}@example.com`, password: "Test-cv-9!x", email_confirm: true })).data.user; ids.users.push(u.id); return { id: u.id, email: u.email }; };
  const A = await mk("a"), B = await mk("b");
  const [ca, cb] = [await login(A), await login(B)];
  const { data: pl } = await svc.from("playlists").insert({ owner_id: A.id, name: `Cover ${tag}` }).select().single();
  const req = { playlistId: pl.id, contentType: "image/png", size: png.length };

  let r = await post(null, req); check("chưa đăng nhập → bị chặn (307 /login)", r.status === 307, r.status);
  r = await post(cb, req); check("người ngoài playlist → 403", r.status === 403, r.status);
  r = await post(ca, { ...req, contentType: "image/gif" }); check("gif → 400", r.status === 400, r.status);
  r = await post(ca, { ...req, size: 6 * 1024 * 1024 }); check("> 5 MB → 400", r.status === 400, r.status);
  r = await post(ca, { ...req, playlistId: "not-a-uuid" }); check("playlistId sai → 400", r.status === 400, r.status);

  r = await post(ca, req); const up = await r.json();
  check("chủ xin URL upload → 200 + key đúng thư mục playlist", r.status === 200 && up.key?.startsWith(`covers/playlists/${pl.id}/`) && !!up.uploadUrl, JSON.stringify(up));
  ids.keys.push(up.key);
  const bad = await fetch(up.uploadUrl, { method: "PUT", headers: { "content-type": "image/png", "cache-control": CC }, body: Buffer.concat([png, Buffer.alloc(50)]) });
  check("upload file to hơn dung lượng đã khai → R2 từ chối", !bad.ok, bad.status);
  const put = await fetch(up.uploadUrl, { method: "PUT", headers: { "content-type": "image/png", "cache-control": CC }, body: png });
  check("PUT ảnh lên R2 qua URL cấp phát", put.ok, `${put.status} ${await put.text()}`);
  const noCc = await fetch(up.uploadUrl, { method: "PUT", headers: { "content-type": "image/png" }, body: png });
  check("PUT thiếu cache-control → R2 từ chối (header đã được ký)", noCc.status === 403, noCc.status);
  const got = await fetch(`${R2_PUBLIC_URL}/${up.key}`);
  check("file có Cache-Control immutable", got.headers.get("cache-control") === CC, got.headers.get("cache-control"));
  check("ảnh đọc được qua URL công khai, đúng loại", got.ok && got.headers.get("content-type") === "image/png" && Buffer.from(await got.arrayBuffer()).equals(png), got.status);

  // gán cover_key rồi xem trang playlist + sidebar có ảnh
  await svc.from("playlists").update({ cover_key: up.key }).eq("id", pl.id);
  const html = await (await fetch(`${base}/playlist/${pl.id}`, { headers: { cookie: ca } })).text();
  check("trang playlist dùng ảnh bìa", html.includes(`${R2_PUBLIC_URL}/${up.key}`));
  const home = await (await fetch(`${base}/`, { headers: { cookie: ca } })).text();
  check("sidebar dùng ảnh bìa", home.includes(`${R2_PUBLIC_URL}/${up.key}`));
  // xoá ảnh tạm khi chọn ảnh khác (DELETE /api/upload-url): chỉ ảnh tạm của playlist này, không đụng ảnh đang dùng
  const alive = async (k) => (await fetch(`${R2_PUBLIC_URL}/${k}`, { headers: { Range: "bytes=0-0" } })).status < 300;
  const del = (cookie, body) => fetch(`${base}/api/upload-url`, { method: "DELETE", redirect: "manual", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  const tmp = await (await post(ca, req)).json(); ids.keys.push(tmp.key);
  await fetch(tmp.uploadUrl, { method: "PUT", headers: { "content-type": "image/png", "cache-control": CC }, body: png });
  r = await del(null, { playlistId: pl.id, key: tmp.key }); check("DELETE ảnh tạm: chưa đăng nhập → bị chặn, file còn", r.status === 307 && (await alive(tmp.key)), r.status);
  r = await del(cb, { playlistId: pl.id, key: tmp.key }); check("DELETE ảnh tạm: người ngoài playlist → 403, file còn", r.status === 403 && (await alive(tmp.key)), r.status);
  r = await del(ca, { playlistId: pl.id, key: up.key }); check("DELETE: ảnh đang là cover_key → 400, file còn", r.status === 400 && (await alive(up.key)), r.status);
  r = await del(ca, { playlistId: pl.id, key: `covers/playlists/${crypto.randomUUID()}/${crypto.randomUUID()}.png` }); check("DELETE: key của playlist khác → 400", r.status === 400, r.status);
  r = await del(ca, { playlistId: pl.id, key: tmp.key }); check("DELETE: ảnh tạm của playlist → 200, xoá khỏi R2", r.status === 200 && !(await alive(tmp.key)), r.status);
} catch (e) { fails++; console.error("ERROR", e); }
finally {
  for (const Key of ids.keys) await r2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key })).catch(() => {});
  for (const id of ids.users) await svc.auth.admin.deleteUser(id);
  console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
}
