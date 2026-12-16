// Profile user: sửa tên + avatar (R2 thật), trang /user/<id> (Public Playlists), menu header — Supabase + app thật ($BASE, mặc định :3100). Tự dọn.
// Cần migration 0007 và `pnpm build && pnpm start -p 3100`. Chạy: node --env-file=.env.local scripts/test-profile.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const r2 = new S3Client({ region: "auto", endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });
const tag = Date.now(), pw = "Test-prf-9!x", CC = "public, max-age=31536000, immutable";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node;
const actionId = (name) => Object.entries(manifest).find(([, v]) => v.exportedName === name && v.filename.endsWith("(app)/user/actions.ts"))?.[0];
const call = async (name, args, cookie) => (await fetch(`${base}/liked`, { method: "POST", headers: { "Next-Action": actionId(name), "Content-Type": "text/plain;charset=UTF-8", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(args) })).text();
const alive = async (k) => (await fetch(`${R2_PUBLIC_URL}/${k}`, { headers: { Range: "bytes=0-0" } })).status < 300;
let dumpN = 0;
const page = async (path, cookie) => { const r = await fetch(`${base}${path}`, { redirect: "manual", headers: { cookie } }); const html = await r.text(); if (process.env.DUMP) writeFileSync(`${process.env.DUMP}/prof-${dumpN++}.html`, `<!-- ${path} ${r.status} -->\n${html}`); return { status: r.status, html }; };
// React chèn <!-- --> giữa các text node cạnh nhau ("2<!-- --> Public <!-- -->Playlists")
const pub = (n) => new RegExp(`>${n}(<!-- -->)? Public (<!-- -->)?${n === 1 ? "Playlist(?!s)" : "Playlists"}`);
const send = (method, cookie, body) => fetch(`${base}/api/upload-url`, { method, redirect: "manual", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });

const users = [], playlists = [], keys = [];
try {
  const probe = await svc.from("saved_playlists").select("user_id").limit(1);
  if (probe.error) { console.log("Chưa chạy migration 0007_library.sql:", probe.error.message); process.exit(2); }

  const mk = async (l, role) => {
    const u = (await svc.auth.admin.createUser({ email: `prf-${l}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
    users.push(u.id);
    if (role) await svc.from("profiles").update({ role }).eq("id", u.id);
    const jar = {};
    const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l2) => l2.forEach((x) => (jar[x.name] = x.value)) } });
    await sb.auth.signInWithPassword({ email: u.email, password: pw });
    return { id: u.id, email: u.email, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") };
  };
  const [A, B, H] = [await mk("a"), await mk("b"), await mk("hone", "admin")];
  const prof = async (u) => (await svc.from("profiles").select("display_name,avatar_key").eq("id", u.id).single()).data;
  const upload = async (cookie) => {
    const r = await send("POST", cookie, { avatar: true, contentType: "image/png", size: png.length }); const d = await r.json();
    if (r.status !== 200) return { status: r.status };
    const put = await fetch(d.uploadUrl, { method: "PUT", headers: { "content-type": "image/png", "cache-control": CC }, body: png });
    keys.push(d.key);
    return { status: r.status, key: d.key, put: put.status };
  };

  // ── upload avatar
  let r = await send("POST", null, { avatar: true, contentType: "image/png", size: png.length });
  check("upload-url avatar: chưa đăng nhập → bị chặn", r.status === 307 || r.status === 401, r.status);
  r = await send("POST", A.cookie, { avatar: true, contentType: "image/gif", size: 10 }); check("avatar gif → 400", r.status === 400, r.status);
  r = await send("POST", A.cookie, { avatar: true, contentType: "image/png", size: 6 * 1024 * 1024 }); check("avatar > 5 MB → 400", r.status === 400, r.status);
  r = await send("POST", A.cookie, { avatar: true, artistId: crypto.randomUUID(), contentType: "image/png", size: 10 }); check("avatar kèm đích khác (artistId) → 400", r.status === 400, r.status);
  r = await send("POST", A.cookie, { avatar: "yes", contentType: "image/png", size: 10 }); check("avatar không phải true → 400", r.status === 400, r.status);
  const u1 = await upload(A.cookie);
  check("user xin URL avatar: key avatars/<userId>/<uuid>.png + PUT OK", u1.status === 200 && new RegExp(`^avatars/${A.id}/[0-9a-f-]{36}\\.png$`).test(u1.key) && u1.put === 200, JSON.stringify(u1));
  const got = await fetch(`${R2_PUBLIC_URL}/${u1.key}`);
  check("avatar đọc được qua URL công khai + Cache-Control immutable", got.ok && got.headers.get("cache-control") === CC, got.status);

  // ── updateProfile
  await call("updateProfile", [{ name: "  Nguyễn   Thanh \n Hải  ", avatarKey: u1.key }], A.cookie);
  let p = await prof(A);
  check("updateProfile: tên cắt + gộp khoảng trắng, lưu avatar", p.display_name === "Nguyễn Thanh Hải" && p.avatar_key === u1.key, JSON.stringify(p));
  await call("updateProfile", [{ name: "Chỉ đổi tên" }], A.cookie);
  p = await prof(A); check("updateProfile không gửi avatarKey → giữ avatar", p.display_name === "Chỉ đổi tên" && p.avatar_key === u1.key && (await alive(u1.key)));
  await call("updateProfile", [{ name: "   " }], A.cookie);
  await call("updateProfile", [{ name: "x".repeat(51) }], A.cookie);
  check("tên rỗng / 51 ký tự bị từ chối → giữ nguyên", (await prof(A)).display_name === "Chỉ đổi tên");
  const bKey = await upload(B.cookie);
  await call("updateProfile", [{ name: "Hack", avatarKey: bKey.key }], A.cookie);
  p = await prof(A); check("avatar key của user khác bị từ chối → không đổi gì (kể cả tên)", p.display_name === "Chỉ đổi tên" && p.avatar_key === u1.key, JSON.stringify(p));
  for (const bad of [`avatars/${A.id}/../x.png`, "https://evil.com/a.png", `covers/playlists/${crypto.randomUUID()}/${crypto.randomUUID()}.png`]) await call("updateProfile", [{ name: "Hack", avatarKey: bad }], A.cookie);
  check("key lạ / link ngoài / path traversal bị từ chối", (await prof(A)).display_name === "Chỉ đổi tên");
  await call("updateProfile", [{ name: "Không đăng nhập" }], undefined);
  check("chưa đăng nhập gọi updateProfile → không ai đổi tên", (await prof(A)).display_name === "Chỉ đổi tên" && (await prof(B)).display_name === `prf-b-${tag}`);

  // đổi avatar → file cũ bị xoá
  const u2 = await upload(A.cookie);
  await call("updateProfile", [{ name: "Chỉ đổi tên", avatarKey: u2.key }], A.cookie);
  p = await prof(A);
  check("đổi avatar: avatar mới được lưu, file cũ bị xoá khỏi R2, file mới còn", p.avatar_key === u2.key && !(await alive(u1.key)) && (await alive(u2.key)));

  // ảnh tạm: chọn ảnh khác trong modal → ảnh tạm cũ bị xoá; ảnh đang dùng / của người khác không xoá được
  const tmp = await upload(A.cookie);
  const del = (cookie, k) => send("DELETE", cookie, { avatar: true, key: k });
  r = await del(A.cookie, u2.key); check("DELETE ảnh tạm: avatar đang dùng → 400, file còn", r.status === 400 && (await alive(u2.key)), r.status);
  r = await del(B.cookie, tmp.key); check("DELETE ảnh tạm: key của user khác → 400, file còn", r.status === 400 && (await alive(tmp.key)), r.status);
  r = await del(null, tmp.key); check("DELETE ảnh tạm: chưa đăng nhập → bị chặn, file còn", (r.status === 307 || r.status === 401) && (await alive(tmp.key)), r.status);
  r = await del(A.cookie, tmp.key); check("DELETE ảnh tạm của mình → 200, xoá khỏi R2", r.status === 200 && !(await alive(tmp.key)), r.status);

  // gỡ avatar
  await call("updateProfile", [{ name: "Chỉ đổi tên", avatarKey: null }], A.cookie);
  p = await prof(A); check("avatarKey=null → gỡ avatar + xoá file R2", p.avatar_key === null && !(await alive(u2.key)));

  // ── trang profile
  const mkList = async (owner, name, isPublic) => { const id = (await svc.from("playlists").insert({ owner_id: owner, name: `${name} ${tag}`, is_public: isPublic }).select("id").single()).data.id; playlists.push(id); return id; };
  await mkList(A.id, "PubOne", true); await mkList(A.id, "PubTwo", true); await mkList(A.id, "PrivOne", false);
  const u3 = await upload(A.cookie);
  await call("updateProfile", [{ name: "Chỉ đổi tên", avatarKey: u3.key }], A.cookie);
  let pg = await page(`/user/${A.id}`, B.cookie);
  check("người khác xem profile: tên, \"Profile\", avatar, đếm đúng \"2 Public Playlists\"", pg.status === 200 && pg.html.includes("Chỉ đổi tên") && pg.html.includes(">Profile<") && pub(2).test(pg.html) && pg.html.includes(`src="${R2_PUBLIC_URL}/${u3.key}"`));
  check("hàng Public Playlists: có 2 playlist public, \"By <tên>\", KHÔNG lộ playlist private", pg.html.includes(`PubOne ${tag}`) && pg.html.includes(`PubTwo ${tag}`) && pg.html.includes("By Chỉ đổi tên") && !pg.html.includes(`PrivOne ${tag}`));
  check("người khác không có nút \"…\" sửa profile", !pg.html.includes('aria-label="More options"'));
  pg = await page(`/user/${A.id}`, A.cookie);
  check("chủ profile thấy nút \"…\" (mở popover Edit profile), không có icon bánh răng", pg.html.includes('aria-label="More options"') && !/aria-label="(Settings|Setting)"/i.test(pg.html));
  await svc.from("playlists").delete().eq("id", playlists[1]);
  pg = await page(`/user/${A.id}`, B.cookie);
  check("còn 1 playlist public → \"1 Public Playlist\" (số ít)", pub(1).test(pg.html) && !pub(2).test(pg.html));
  pg = await page(`/user/${B.id}`, A.cookie);
  check("user không có playlist public → \"0 Public Playlists\", vẫn hiện trang", pg.status === 200 && pub(0).test(pg.html));
  pg = await page(`/user/${crypto.randomUUID()}`, A.cookie);
  check("profile không tồn tại → not-found", pg.html.includes("noindex"));

  // ── menu header: avatar + link Profile
  pg = await page("/liked", A.cookie);
  check("menu header có link Profile → /user/<mình> và avatar thật", pg.html.includes(`href="/user/${A.id}"`) && pg.html.includes(`${R2_PUBLIC_URL}/${u3.key}`));
  pg = await page("/liked", B.cookie);
  check("menu header của user khác trỏ về profile của chính họ", pg.html.includes(`href="/user/${B.id}"`) && !pg.html.includes(`href="/user/${A.id}"`));

  // ── admin hiện là Rhythm, không sửa được profile ở đây
  pg = await page(`/user/${H.id}`, B.cookie);
  check("profile của admin (người khác xem): hiện \"Rhythm\", tên thật không lộ", pg.html.includes("Rhythm") && !pg.html.includes(`prf-hone-${tag}`));
  pg = await page(`/user/${H.id}`, H.cookie);
  check("admin xem profile của mình: hiện \"Rhythm\", không có nút sửa", pg.html.includes("Rhythm") && !pg.html.includes('aria-label="More options"'));
} finally {
  for (const id of playlists) await svc.from("playlists").delete().eq("id", id);
  for (const Key of keys) await r2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key })).catch(() => {});
  for (const id of users) await svc.auth.admin.deleteUser(id);
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
