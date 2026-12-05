// F2: /admin/artists + Server Action create/update/delete + upload ảnh nghệ sĩ lên R2 thật (tự dọn). Cần `pnpm build && pnpm start -p 3100`.
// Chạy: node --env-file=.env.local scripts/test-admin-artists.mjs
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const r2 = new S3Client({ region: "auto", endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });
const tag = Date.now(), pw = "Test-art-9!x", CC = "public, max-age=31536000, immutable";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node;
const actionId = (name) => Object.entries(manifest).find(([, v]) => v.exportedName === name && v.filename.endsWith("(admin)/admin/artists/actions.ts"))?.[0];
const call = async (name, args, cookie) => (await fetch(`${base}/admin/artists`, { method: "POST", headers: { "Next-Action": actionId(name), "Content-Type": "text/plain;charset=UTF-8", cookie }, body: JSON.stringify(args) })).text();
const row = async (id) => (await svc.from("artists").select("*").eq("id", id).maybeSingle()).data;
const alive = async (k) => (await fetch(`${R2_PUBLIC_URL}/${k}`, { headers: { Range: "bytes=0-0" } })).status < 300;
const post = (cookie, body) => fetch(`${base}/api/upload-url`, { method: "POST", redirect: "manual", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });
const uploadImg = async (cookie, artistId) => {
  const r = await post(cookie, { artistId, contentType: "image/png", size: png.length }); const d = await r.json();
  const put = await fetch(d.uploadUrl, { method: "PUT", headers: { "content-type": "image/png", "cache-control": CC }, body: png });
  return { status: r.status, key: d.key, put: put.status };
};

const users = [], artists = [], keys = [];
try {
  const mk = async (l, role) => {
    const u = (await svc.auth.admin.createUser({ email: `art-${l}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
    users.push(u.id);
    if (role) await svc.from("profiles").update({ role }).eq("id", u.id);
    const jar = {};
    const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l2) => l2.forEach((c) => (jar[c.name] = c.value)) } });
    await sb.auth.signInWithPassword({ email: u.email, password: pw });
    return { ...u, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") };
  };
  const admin = await mk("admin", "admin"), user = await mk("user");
  const newId = () => { const id = crypto.randomUUID(); artists.push(id); return id; };

  // upload ảnh nghệ sĩ
  const probe = newId();
  let r = await post(user.cookie, { artistId: probe, contentType: "image/png", size: png.length }); check("upload-url ảnh nghệ sĩ: user thường → 403", r.status === 403 || r.status === 307, r.status);
  r = await post(admin.cookie, { artistId: "nope", contentType: "image/png", size: png.length }); check("artistId sai định dạng → 400", r.status === 400, r.status);
  r = await post(admin.cookie, { artistId: probe, contentType: "image/gif", size: 10 }); check("gif → 400", r.status === 400, r.status);
  const up1 = await uploadImg(admin.cookie, probe); keys.push(up1.key);
  check("admin xin URL → key trong artists/<id>/ + PUT (kèm cache-control) OK", up1.status === 200 && up1.key.startsWith(`artists/${probe}/`) && up1.put === 200, JSON.stringify(up1));
  const got = await fetch(`${R2_PUBLIC_URL}/${up1.key}`);
  check("ảnh đọc được, Cache-Control immutable", got.ok && got.headers.get("cache-control") === CC);

  // createArtist
  const name = `Art ${tag}`;
  await call("createArtist", [probe, { name: "  " + name + " ", bio: " Bio ", imageKey: up1.key }], admin.cookie);
  let a = await row(probe);
  check("createArtist: lưu tên đã cắt khoảng trắng, bio, image_key", a?.name === name && a?.bio === "Bio" && a?.image_key === up1.key, JSON.stringify(a));
  const bad1 = newId();
  // xoá ảnh tạm khi chọn ảnh khác (DELETE /api/upload-url)
  const tmp = await uploadImg(admin.cookie, probe); keys.push(tmp.key);
  const del = (cookie, body) => fetch(`${base}/api/upload-url`, { method: "DELETE", redirect: "manual", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });
  r = await del(user.cookie, { artistId: probe, key: tmp.key }); check("DELETE ảnh tạm: user thường bị chặn, file còn", (r.status === 403 || r.status === 307) && (await alive(tmp.key)), r.status);
  r = await del(admin.cookie, { artistId: probe, key: up1.key }); check("DELETE: ảnh đang là image_key → 400, file còn", r.status === 400 && (await alive(up1.key)), r.status);
  r = await del(admin.cookie, { artistId: crypto.randomUUID(), key: tmp.key }); check("DELETE: key của nghệ sĩ khác → 400, file còn", r.status === 400 && (await alive(tmp.key)), r.status);
  r = await del(admin.cookie, { artistId: probe, key: tmp.key }); check("DELETE: ảnh tạm của nghệ sĩ → 200, xoá khỏi R2", r.status === 200 && !(await alive(tmp.key)), r.status);
  await call("createArtist", [bad1, { name: "X", bio: "", imageKey: up1.key }], admin.cookie);
  check("createArtist: image_key của nghệ sĩ khác bị từ chối", !(await row(bad1)));
  const bad2 = newId();
  await call("createArtist", [bad2, { name: "   ", bio: "" }], admin.cookie);
  check("createArtist: tên rỗng bị từ chối", !(await row(bad2)));
  const bad3 = newId();
  await call("createArtist", [bad3, { name: "Hack", bio: "" }], user.cookie);
  check("user thường gọi createArtist → không tạo được", !(await row(bad3)));
  const plain = newId();
  await call("createArtist", [plain, { name: `Plain ${tag}`, bio: "" }], admin.cookie);
  a = await row(plain); check("createArtist không ảnh: image_key null, bio null", a?.image_key === null && a?.bio === null);

  // trang
  let h = await (await fetch(`${base}/admin/artists`, { headers: { cookie: admin.cookie } })).text();
  check("trang /admin/artists liệt kê nghệ sĩ + nút New artist", h.includes(name) && h.includes(`Plain ${tag}`) && h.includes("New artist"));
  r = await fetch(`${base}/admin/artists`, { redirect: "manual", headers: { cookie: user.cookie } }); check("user thường → redirect về /", r.status === 307);
  h = await (await fetch(`${base}/artist/${probe}`, { headers: { cookie: user.cookie } })).text();
  check("trang /artist/<id> của user hiện nghệ sĩ mới", h.includes(name));

  // updateArtist: đổi tên + thay ảnh → ảnh cũ bị xoá khỏi R2
  const up2 = await uploadImg(admin.cookie, probe); keys.push(up2.key);
  await call("updateArtist", [probe, { name: `${name} v2`, bio: "", imageKey: up2.key }], admin.cookie);
  a = await row(probe);
  check("updateArtist: đổi tên, bio rỗng → null, ảnh mới", a?.name === `${name} v2` && a?.bio === null && a?.image_key === up2.key, JSON.stringify(a));
  check("updateArtist: ảnh cũ bị xoá khỏi R2, ảnh mới còn", !(await alive(up1.key)) && (await alive(up2.key)));
  await call("updateArtist", [probe, { name: `${name} v3`, bio: "" }], admin.cookie);
  a = await row(probe); check("updateArtist không gửi imageKey → giữ ảnh", a?.name === `${name} v3` && a?.image_key === up2.key);
  await call("updateArtist", [probe, { name: `${name} v3`, bio: "", imageKey: `artists/${plain}/${crypto.randomUUID()}.png` }], admin.cookie);
  a = await row(probe); check("updateArtist: image_key của nghệ sĩ khác bị từ chối → giữ ảnh", a?.image_key === up2.key, a?.image_key);
  await call("updateArtist", [probe, { name: `${name} v3`, bio: "", imageKey: null }], admin.cookie);
  a = await row(probe); check("updateArtist imageKey=null → gỡ ảnh + xoá file R2", a?.image_key === null && !(await alive(up2.key)));

  // deleteArtist: còn bài → chặn
  const up3 = await uploadImg(admin.cookie, probe); keys.push(up3.key);
  await call("updateArtist", [probe, { name: `${name} v3`, bio: "", imageKey: up3.key }], admin.cookie);
  const { data: track } = await svc.from("tracks").insert({ title: `T ${tag}`, artist_id: probe, audio_key: "https://example.com/a.mp3", duration: 10, source: "manual", is_public: true }).select("id").single();
  let t = await call("deleteArtist", [probe], admin.cookie);
  check("deleteArtist: còn bài → bị chặn + báo số bài", t.includes("Delete its 1 song first") && !!(await row(probe)), t.slice(0, 100));
  await call("deleteArtist", [probe], user.cookie);
  check("user thường gọi deleteArtist → không xoá được", !!(await row(probe)));
  await svc.from("tracks").delete().eq("id", track.id);
  await call("deleteArtist", [probe], admin.cookie);
  check("deleteArtist: hết bài → xoá nghệ sĩ + ảnh R2", !(await row(probe)) && !(await alive(up3.key)));
  await call("deleteArtist", [plain], admin.cookie);
  check("deleteArtist nghệ sĩ không ảnh", !(await row(plain)));

  // 3 ảnh: avatar (image_key) / cover (cover_key) / about (about_key)
  const tri = newId();
  const [ti, tc, ta] = [await uploadImg(admin.cookie, tri), await uploadImg(admin.cookie, tri), await uploadImg(admin.cookie, tri)]; keys.push(ti.key, tc.key, ta.key);
  await call("createArtist", [tri, { name: `Tri ${tag}`, bio: "bio", imageKey: ti.key, coverKey: tc.key, aboutKey: ta.key }], admin.cookie);
  a = await row(tri);
  check("createArtist: lưu đủ 3 ảnh vào 3 cột (image / cover / about)", a?.image_key === ti.key && a?.cover_key === tc.key && a?.about_key === ta.key, JSON.stringify(a));
  const dup = newId(), dupUp = await uploadImg(admin.cookie, dup); keys.push(dupUp.key);
  await call("createArtist", [dup, { name: `Dup ${tag}`, bio: "", imageKey: dupUp.key, coverKey: dupUp.key }], admin.cookie);
  check("createArtist: hai ảnh dùng chung một file bị từ chối", !(await row(dup)));
  const alien = newId();
  await call("createArtist", [alien, { name: `Alien ${tag}`, bio: "", aboutKey: tc.key }], admin.cookie);
  check("createArtist: about_key của nghệ sĩ khác bị từ chối", !(await row(alien)));
  const tc2 = await uploadImg(admin.cookie, tri); keys.push(tc2.key);
  await call("updateArtist", [tri, { name: `Tri ${tag}`, bio: "bio", coverKey: tc2.key }], admin.cookie);
  a = await row(tri);
  check("updateArtist: thay cover → cover cũ bị xoá R2; avatar + about giữ nguyên, còn trên R2", a?.cover_key === tc2.key && a.image_key === ti.key && a.about_key === ta.key && !(await alive(tc.key)) && (await alive(tc2.key)) && (await alive(ti.key)) && (await alive(ta.key)));
  await call("updateArtist", [tri, { name: `Tri ${tag}`, bio: "bio", aboutKey: tc2.key }], admin.cookie);
  a = await row(tri); check("updateArtist: about_key trùng file cover bị từ chối → giữ nguyên", a?.about_key === ta.key && a.cover_key === tc2.key && (await alive(ta.key)));
  await call("updateArtist", [tri, { name: `Tri ${tag}`, bio: "bio", aboutKey: null }], admin.cookie);
  a = await row(tri); check("updateArtist aboutKey=null → gỡ about + xoá file; cover / avatar còn", a?.about_key === null && !(await alive(ta.key)) && !!a.cover_key && !!a.image_key && (await alive(tc2.key)));
  const tmpW = await uploadImg(admin.cookie, tri); keys.push(tmpW.key);
  const delTmp = (k, cookie = admin.cookie) => fetch(`${base}/api/upload-url`, { method: "DELETE", redirect: "manual", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ artistId: tri, key: k }) });
  r = await delTmp(tc2.key); check("DELETE ảnh tạm: cover đang dùng → 400, file còn", r.status === 400 && (await alive(tc2.key)), r.status);
  r = await delTmp(tmpW.key); check("DELETE ảnh tạm của nghệ sĩ (chưa lưu) → 200, xoá khỏi R2", r.status === 200 && !(await alive(tmpW.key)), r.status);
  await call("deleteArtist", [tri], admin.cookie);
  check("deleteArtist: xoá cả 3 ảnh khỏi R2", !(await row(tri)) && !(await alive(ti.key)) && !(await alive(tc2.key)));

  // xoá nghệ sĩ + toàn bộ bài (hướng 2): impact, chặn khi thiếu cờ, dọn đúng file R2, không đụng file khác
  const big = newId();
  await call("createArtist", [big, { name: `Big ${tag}`, bio: "" }], admin.cookie);
  const mkTrack = async (title, audioKey) => { const id = crypto.randomUUID(); await svc.from("tracks").insert({ id, title, artist_id: big, audio_key: audioKey, duration: 5, source: "manual", is_public: true }); return id; };
  const put = (k) => r2.send(new PutObjectCommand({ Bucket: R2_BUCKET, Key: k, Body: "x", ContentType: "audio/mpeg" }));
  const tid1 = crypto.randomUUID(), decoy = `_test/decoy-${tag}.mp3`;
  const k1 = `tracks/${tid1}/audio.mp3`, k1c = `tracks/${tid1}/cover.webp`;
  await put(k1); await put(k1c); await put(decoy); keys.push(k1, k1c, decoy);
  await svc.from("tracks").insert({ id: tid1, title: `Own ${tag}`, artist_id: big, audio_key: k1, cover_key: k1c, duration: 5, source: "manual", is_public: true });
  const tid2 = await mkTrack(`Ext ${tag}`, "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3"); // link ngoài
  const tid3 = await mkTrack(`Decoy ${tag}`, decoy); // trỏ vào file không thuộc tracks/<id>/ → không được xoá
  const { data: pls } = await svc.from("playlists").insert([{ owner_id: user.id, name: `P1 ${tag}` }, { owner_id: admin.id, name: `P2 ${tag}` }]).select("id");
  await svc.from("playlist_tracks").insert([{ playlist_id: pls[0].id, track_id: tid1 }, { playlist_id: pls[0].id, track_id: tid2 }, { playlist_id: pls[1].id, track_id: tid1 }]);
  await svc.from("likes").insert([{ user_id: user.id, track_id: tid1 }, { user_id: admin.id, track_id: tid1 }, { user_id: user.id, track_id: tid3 }]);

  t = await call("getArtistDeleteImpact", [big], admin.cookie);
  check("impact: 3 bài, 2 playlist, 3 like", /"songs":3,"playlists":2,"likes":3/.test(t) || (t.includes('"songs":3') && t.includes('"playlists":2') && t.includes('"likes":3')), t.slice(-160));
  t = await call("getArtistDeleteImpact", [big], user.cookie);
  check("impact: user thường không xem được", !t.includes('"songs"'));
  await call("deleteArtist", [big, { withSongs: true }], user.cookie);
  check("user thường gọi deleteArtist withSongs → không xoá gì", !!(await row(big)) && (await svc.from("tracks").select("id").eq("artist_id", big)).data.length === 3);
  t = await call("deleteArtist", [big], admin.cookie);
  check("không có withSongs → vẫn chặn, báo 3 bài", t.includes("Delete its 3 songs first") && !!(await row(big)));
  await call("deleteArtist", [big, { withSongs: true }], admin.cookie);
  check("withSongs: xoá nghệ sĩ + cả 3 bài", !(await row(big)) && (await svc.from("tracks").select("id").in("id", [tid1, tid2, tid3])).data.length === 0);
  check("bài bị gỡ khỏi playlist + likes", (await svc.from("playlist_tracks").select("track_id").in("track_id", [tid1, tid2, tid3])).data.length === 0 && (await svc.from("likes").select("track_id").in("track_id", [tid1, tid3])).data.length === 0);
  check("playlist của user vẫn còn (chỉ mất bài)", (await svc.from("playlists").select("id").in("id", pls.map((p) => p.id))).data.length === 2);
  check("file tracks/<id>/ trên R2 bị xoá", !(await alive(k1)) && !(await alive(k1c)));
  check("file không thuộc tracks/<id>/ (decoy) KHÔNG bị xoá", await alive(decoy));
  await svc.from("playlists").delete().in("id", pls.map((p) => p.id));
} finally {
  for (const id of artists) await svc.from("artists").delete().eq("id", id);
  for (const k of keys) await r2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: k })).catch(() => {});
  for (const id of users) await svc.auth.admin.deleteUser(id);
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
