// Nhạc Premium trên hệ thật: upload vào bucket PRIVATE, createTrack khoá lỗ hổng key↔access, /api/stream/[id] (401 / 403 / 302 + token Worker),
// setTrackAccess + setTracksAccess (chuyển file giữa 2 bucket: copy → đổi DB → xoá cũ), xoá bài Premium. Supabase + R2 thật, tự dọn.
// KHÔNG gọi Cloudflare Worker (chưa cần deploy): chỉ kiểm URL redirect + chữ ký token. Cần migration 0008 + 0009 và `pnpm build && pnpm start -p 3100`
// (hoặc BASE=http://localhost:<cổng khác>). Chạy: node --env-file=.env.local scripts/test-premium-stream.mjs
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { DeleteObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { verifyStreamToken } from "../src/use-cases/stream-token.ts";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: skey, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PREMIUM_BUCKET, R2_PUBLIC_URL, STREAM_BASE_URL, STREAM_SIGNING_KEY } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, skey, { auth: { persistSession: false } });
const r2 = new S3Client({ region: "auto", endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });
const tag = Date.now(), pw = "Test-prm-9!x", CC = "public, max-age=31536000, immutable";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
if (!R2_PREMIUM_BUCKET || !STREAM_BASE_URL || !STREAM_SIGNING_KEY) { console.log("Chưa chạy migration / cấu hình: thiếu R2_PREMIUM_BUCKET / STREAM_BASE_URL / STREAM_SIGNING_KEY"); process.exit(2); }

const mp3 = Buffer.concat([Buffer.from("ID3\x04\x00\x00\x00\x00\x00\x00"), Buffer.alloc(3000, 7)]);
const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node;
const actionId = (name) => Object.entries(manifest).find(([, v]) => v.exportedName === name && v.filename.endsWith("(admin)/admin/tracks/actions.ts"))?.[0];
const call = async (name, args, cookie) => (await fetch(`${base}/admin/tracks`, { method: "POST", headers: { "Next-Action": actionId(name), "Content-Type": "text/plain;charset=UTF-8", cookie }, body: JSON.stringify(args) })).text();
const row = async (id) => (await svc.from("tracks").select("*").eq("id", id).maybeSingle()).data;
const inBucket = async (Bucket, Key) => r2.send(new HeadObjectCommand({ Bucket, Key })).then(() => true, () => false);
const pub = async (k) => (await fetch(`${R2_PUBLIC_URL}/${k}`, { headers: { Range: "bytes=0-0" } })).status;
const post = (cookie, body) => fetch(`${base}/api/upload-url`, { method: "POST", redirect: "manual", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });
const stream = (id, cookie) => fetch(`${base}/api/stream/${id}`, { redirect: "manual", headers: cookie ? { cookie } : {} });

const users = [], tracks = [], objs = []; // objs: { bucket, key }
let artistId;
const upload = async (cookie, trackId, access) => {
  const r = await post(cookie, { trackId, kind: "audio", contentType: "audio/mpeg", size: mp3.length, ...(access ? { access } : {}) });
  const d = await r.json();
  if (!d.uploadUrl) return { status: r.status, error: d.error };
  const put = await fetch(d.uploadUrl, { method: "PUT", headers: { "content-type": "audio/mpeg", "cache-control": CC }, body: mp3 });
  objs.push({ bucket: d.key.startsWith("premium/") ? R2_PREMIUM_BUCKET : R2_BUCKET, key: d.key });
  return { status: r.status, key: d.key, put: put.status };
};
const newId = () => { const id = crypto.randomUUID(); tracks.push(id); return id; };

try {
  const probe = await svc.from("tracks").select("access").limit(1);
  if (probe.error) { console.log("Chưa chạy migration 0009_track_access.sql:", probe.error.message); process.exit(2); }
  const mk = async (l, role) => {
    const u = (await svc.auth.admin.createUser({ email: `prm-${l}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
    users.push(u.id);
    if (role) await svc.from("profiles").update({ role }).eq("id", u.id);
    const jar = {};
    const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l2) => l2.forEach((c) => (jar[c.name] = c.value)) } });
    await sb.auth.signInWithPassword({ email: u.email, password: pw });
    return { ...u, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") };
  };
  const admin = await mk("admin", "admin"), free = await mk("free"), prem = await mk("prem");
  const sub = await svc.rpc("apply_subscription_snapshot", { p_user: prem.id, p_plan: "individual", p_interval: "month", p_status: "active", p_period_end: new Date(Date.now() + 30 * 864e5).toISOString(), p_cancel_at_period_end: false, p_sub_id: `sub_test_${tag}`, p_event_at: new Date().toISOString() });
  check("chuẩn bị: user Premium có gói", !sub.error && (await svc.rpc("is_premium", { uid: prem.id })).data !== undefined, sub.error?.message);
  artistId = (await svc.from("artists").insert({ name: `PrmArtist ${tag}` }).select("id").single()).data.id;

  // ── A. upload-url
  const t1 = newId();
  const p1 = await upload(admin.cookie, t1, "premium");
  check("admin xin URL audio premium: key premium/tracks/<id>/<uuid>.mp3 + PUT lên bucket private OK", p1.status === 200 && new RegExp(`^premium/tracks/${t1}/[0-9a-f-]{36}\\.mp3$`).test(p1.key) && p1.put === 200, JSON.stringify(p1));
  check("file premium nằm trong bucket PRIVATE", await inBucket(R2_PREMIUM_BUCKET, p1.key));
  check("…và KHÔNG có trong bucket public (URL công khai 404)", !(await inBucket(R2_BUCKET, p1.key)) && (await pub(p1.key)) === 404, String(await pub(p1.key)));
  let r = await post(free.cookie, { trackId: t1, kind: "audio", contentType: "audio/mpeg", size: 100, access: "premium" });
  check("user thường xin URL premium → bị chặn", r.status === 403 || r.status === 307, r.status);
  r = await post(admin.cookie, { trackId: t1, kind: "audio", contentType: "audio/mpeg", size: 100, access: "gold" });
  check("access lạ → 400", r.status === 400, r.status);
  r = await post(admin.cookie, { trackId: t1, kind: "cover", contentType: "image/png", size: 100, access: "premium" });
  check("ảnh bìa không bao giờ vào bucket private (access bị bỏ qua, key tracks/…)", r.status === 200 && (await r.json()).key.startsWith(`tracks/${t1}/`));
  const f1 = await upload(admin.cookie, t1, undefined);
  check("không gửi access → free (tracks/<id>/…), bucket public", f1.status === 200 && f1.key.startsWith(`tracks/${t1}/`) && f1.put === 200 && (await pub(f1.key)) === 206);

  // ── B. createTrack: khoá lỗ hổng key ↔ access
  await call("createTrack", [t1, { title: `Prem ${tag}`, artistId, audioKey: p1.key, duration: 100, access: "premium", lyrics: "" }], admin.cookie);
  let t = await row(t1);
  check("createTrack premium: access=premium, audio_key premium, public", t?.access === "premium" && t.audio_key === p1.key && t.is_public === true && t.source === "manual", JSON.stringify(t));
  const bad = async (label, id, input) => { await call("createTrack", [id, input], admin.cookie); check(`createTrack: ${label} → không tạo`, !(await row(id))); };
  const b1 = newId(); const bf = await upload(admin.cookie, b1, "free");
  await bad("key FREE nhưng khai access=premium (lỗ hổng cũ)", b1, { title: `X ${tag}`, artistId, audioKey: bf.key, duration: 50, access: "premium", lyrics: "" });
  const b2 = newId(); const bp = await upload(admin.cookie, b2, "premium");
  await bad("key PREMIUM nhưng thiếu access", b2, { title: `X ${tag}`, artistId, audioKey: bp.key, duration: 50, lyrics: "" });
  const b3 = newId(); const bp3 = await upload(admin.cookie, b3, "premium");
  await bad("key PREMIUM nhưng khai access=free", b3, { title: `X ${tag}`, artistId, audioKey: bp3.key, duration: 50, access: "free", lyrics: "" });
  const b4 = newId();
  await bad("link ngoài + access=premium", b4, { title: `X ${tag}`, artistId, audioKey: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3", duration: 50, access: "premium", lyrics: "" });
  const t2 = newId(); const f2 = await upload(admin.cookie, t2, "free");
  await call("createTrack", [t2, { title: `Free ${tag}`, artistId, audioKey: f2.key, duration: 60, access: "free", lyrics: "" }], admin.cookie);
  t = await row(t2); check("createTrack free: access=free, key tracks/…", t?.access === "free" && t.audio_key === f2.key);

  // ── C. /api/stream/[id]
  r = await stream(t1);
  check("không đăng nhập → 401 JSON (không redirect sang trang login)", r.status === 401 && (await r.json()).error === "not_signed_in" && /no-store/.test(r.headers.get("cache-control") ?? ""), r.status);
  r = await stream(t1, free.cookie);
  check("user Free + bài premium → 403 premium_required, KHÔNG có Location", r.status === 403 && (await r.json()).error === "premium_required" && !r.headers.get("location"), r.status);
  r = await stream(t2, free.cookie);
  check("user Free + bài free → 302 tới URL công khai", r.status === 302 && r.headers.get("location") === `${R2_PUBLIC_URL}/${f2.key}` && /no-store/.test(r.headers.get("cache-control") ?? ""), `${r.status} ${r.headers.get("location")}`);
  r = await stream(t1, prem.cookie);
  const loc = new URL(r.headers.get("location") ?? "http://x/");
  const now = Math.floor(Date.now() / 1000), e = loc.searchParams.get("e"), sg = loc.searchParams.get("s");
  check("user Premium + bài premium → 302 tới Worker đúng key", r.status === 302 && `${loc.origin}${loc.pathname}` === `${STREAM_BASE_URL.replace(/\/$/, "")}/${p1.key}`, `${r.status} ${loc.href}`);
  check("…token HMAC hợp lệ với STREAM_SIGNING_KEY, hết hạn ≈ 4 giờ, no-store", (await verifyStreamToken(STREAM_SIGNING_KEY, p1.key, e, sg, now)) && Number(e) - now > 14300 && Number(e) - now <= 14405 && /no-store/.test(r.headers.get("cache-control") ?? ""), `${e} ${now}`);
  check("…token KHÔNG dùng được cho key khác / sau khi hết hạn", !(await verifyStreamToken(STREAM_SIGNING_KEY, p1.key.replace(/.$/, "x"), e, sg, now)) && !(await verifyStreamToken(STREAM_SIGNING_KEY, p1.key, e, sg, Number(e) + 1)));
  r = await stream(t1, admin.cookie); check("admin + bài premium → 302 tới Worker", r.status === 302 && (r.headers.get("location") ?? "").startsWith(STREAM_BASE_URL.replace(/\/$/, "")), r.status);
  for (const id of [crypto.randomUUID(), "nope", "../x"]) { r = await stream(id, prem.cookie); check(`id lạ ${JSON.stringify(id)} → 404`, r.status === 404, r.status); }
  const sunoId = (await svc.from("tracks").insert({ title: `Suno ${tag}`, owner_id: free.id, audio_key: "https://example.com/s.mp3", source: "suno", is_public: false }).select("id").single()).data.id; tracks.push(sunoId);
  r = await stream(sunoId, prem.cookie); check("bài Suno private của người khác → 404 (kể cả user Premium)", r.status === 404, r.status);
  r = await stream(sunoId, free.cookie); check("chủ bài Suno private → 302 tới file của mình", r.status === 302 && r.headers.get("location") === "https://example.com/s.mp3", r.status);

  // ── D. setTrackAccess: copy → đổi DB → xoá cũ
  const oldKey = t1 && (await row(t1)).audio_key, file = oldKey.split("/").pop();
  await call("setTrackAccess", [t1, "free"], free.cookie);
  check("user thường gọi setTrackAccess → không đổi gì", (await row(t1)).access === "premium" && (await row(t1)).audio_key === oldKey);
  await call("setTrackAccess", [t1, "free"], admin.cookie);
  t = await row(t1);
  objs.push({ bucket: R2_BUCKET, key: `tracks/${t1}/${file}` });
  check("premium → free: DB access=free, key tracks/<id>/<cùng tên file>", t.access === "free" && t.audio_key === `tracks/${t1}/${file}`, JSON.stringify([t.access, t.audio_key]));
  check("…file mới nghe được từ URL công khai, file cũ đã xoá khỏi bucket private", (await pub(t.audio_key)) === 206 && !(await inBucket(R2_PREMIUM_BUCKET, oldKey)));
  r = await stream(t1, free.cookie); check("…user Free giờ nghe được (302 công khai)", r.status === 302 && r.headers.get("location") === `${R2_PUBLIC_URL}/${t.audio_key}`, r.status);
  await call("setTrackAccess", [t1, "premium"], admin.cookie);
  t = await row(t1);
  check("free → premium: DB access=premium, key premium/tracks/<id>/<cùng tên file>", t.access === "premium" && t.audio_key === oldKey, JSON.stringify([t.access, t.audio_key]));
  check("…file nằm lại bucket private, URL công khai cũ đã 404", (await inBucket(R2_PREMIUM_BUCKET, oldKey)) && (await pub(`tracks/${t1}/${file}`)) === 404);
  r = await stream(t1, free.cookie); check("…user Free lại bị chặn 403", r.status === 403, r.status);
  await call("setTrackAccess", [t1, "premium"], admin.cookie);
  check("đổi sang access đang có → không làm gì (noop), file vẫn đủ", (await row(t1)).audio_key === oldKey && (await inBucket(R2_PREMIUM_BUCKET, oldKey)));
  await call("setTrackAccess", [t1, "gold"], admin.cookie); check("access lạ → không đổi", (await row(t1)).access === "premium");
  const ext = newId();
  await svc.from("tracks").insert({ id: ext, title: `Ext ${tag}`, artist_id: artistId, audio_key: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3", duration: 10, source: "manual", is_public: true });
  await call("setTrackAccess", [ext, "premium"], admin.cookie);
  check("bài là link ngoài (SoundHelix) → KHÔNG đổi được sang premium", (await row(ext)).access === "free" && (await row(ext)).audio_key.startsWith("https://"));
  await call("setTrackAccess", [crypto.randomUUID(), "premium"], admin.cookie);

  // ── E. đổi hàng loạt
  const f2key = (await row(t2)).audio_key, f2file = f2key.split("/").pop();
  objs.push({ bucket: R2_PREMIUM_BUCKET, key: `premium/tracks/${t2}/${f2file}` });
  await call("setTracksAccess", [[t1, t2, ext], "premium"], admin.cookie);
  const [x1, x2, x3] = await Promise.all([row(t1), row(t2), row(ext)]);
  check("setTracksAccess: bài free → premium, bài đã premium giữ nguyên, bài link ngoài bị bỏ qua", x1.access === "premium" && x2.access === "premium" && x2.audio_key === `premium/tracks/${t2}/${f2file}` && x3.access === "free", JSON.stringify([x1.access, x2.access, x3.access]));
  check("…file của t2 đã sang bucket private, bản public đã xoá", (await inBucket(R2_PREMIUM_BUCKET, x2.audio_key)) && (await pub(f2key)) === 404);
  await call("setTracksAccess", [[t1, t2], "free"], free.cookie);
  check("user thường gọi bulk → không đổi", (await row(t1)).access === "premium");
  await call("setTracksAccess", [Array.from({ length: 51 }, () => crypto.randomUUID()), "free"], admin.cookie);
  await call("setTracksAccess", [[], "free"], admin.cookie);
  await call("setTracksAccess", [["nope"], "free"], admin.cookie);
  check("bulk: > 50 / rỗng / id sai → từ chối, không đổi", (await row(t1)).access === "premium");

  // ── F. updateTrack thay file premium bằng file premium mới; xoá bài premium dọn bucket private
  const p1b = await upload(admin.cookie, t1, "premium");
  await call("updateTrack", [t1, { title: `Prem ${tag}`, artistId, audioKey: p1b.key, duration: 101, access: "premium", lyrics: "" }], admin.cookie);
  t = await row(t1);
  check("updateTrack: thay file premium → DB trỏ file mới, file premium cũ bị xoá khỏi bucket private", t.audio_key === p1b.key && t.duration === 101 && !(await inBucket(R2_PREMIUM_BUCKET, oldKey)) && (await inBucket(R2_PREMIUM_BUCKET, p1b.key)));
  await call("updateTrack", [t1, { title: `Prem2 ${tag}`, artistId, lyrics: "", access: "free" }], admin.cookie);
  t = await row(t1);
  check("updateTrack không gửi file: access bị bỏ qua (vẫn premium, file giữ nguyên)", t.access === "premium" && t.audio_key === p1b.key && t.title === `Prem2 ${tag}`);
  await call("deleteTrack", [t1], admin.cookie);
  check("deleteTrack bài premium: mất dòng DB + file trong bucket private", !(await row(t1)) && !(await inBucket(R2_PREMIUM_BUCKET, p1b.key)));
} finally {
  for (const id of tracks) await svc.from("tracks").delete().eq("id", id);
  if (artistId) await svc.from("artists").delete().eq("id", artistId); // sau khi xoá bài (FK)
  for (const { bucket, key } of objs) await r2.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })).catch(() => {});
  for (const id of users) await svc.auth.admin.deleteUser(id);
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
