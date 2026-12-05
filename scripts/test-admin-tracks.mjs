// F3: upload nhạc + /admin/tracks + Server Action create/update/delete + tìm lyric (R2 thật, LRCLIB thật, tự dọn).
// Cần migration 0004 và `pnpm build && pnpm start -p 3100`. Chạy: node --env-file=.env.local scripts/test-admin-tracks.mjs
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const r2 = new S3Client({ region: "auto", endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });
const tag = Date.now(), pw = "Test-trk-9!x", CC = "public, max-age=31536000, immutable";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const mp3 = Buffer.concat([Buffer.from("ID3\x04\x00\x00\x00\x00\x00\x00"), Buffer.alloc(3000, 7)]); // server không giải mã, chỉ lưu
const LRC = "[00:01.00]first line\n[00:05.50]second line";

const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node;
const actionId = (name) => Object.entries(manifest).find(([, v]) => v.exportedName === name && v.filename.endsWith("(admin)/admin/tracks/actions.ts"))?.[0];
const call = async (name, args, cookie) => (await fetch(`${base}/admin/tracks`, { method: "POST", headers: { "Next-Action": actionId(name), "Content-Type": "text/plain;charset=UTF-8", cookie }, body: JSON.stringify(args) })).text();
const row = async (id) => (await svc.from("tracks").select("*").eq("id", id).maybeSingle()).data;
const alive = async (k) => (await fetch(`${R2_PUBLIC_URL}/${k}`, { headers: { Range: "bytes=0-0" } })).status < 300;
const post = (cookie, body) => fetch(`${base}/api/upload-url`, { method: "POST", redirect: "manual", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });
const upload = async (cookie, trackId, kind, contentType, body) => {
  const r = await post(cookie, { trackId, kind, contentType, size: body.length }); const d = await r.json();
  const put = await fetch(d.uploadUrl, { method: "PUT", headers: { "content-type": contentType, "cache-control": CC }, body });
  keys.push(d.key);
  return { status: r.status, key: d.key, put: put.status };
};

const users = [], tracks = [], keys = [];
let artistId, otherId;
try {
  const probe = await svc.from("tracks").select("lyrics").limit(1);
  if (probe.error) { console.log("Chưa chạy migration 0004_track_lyrics.sql:", probe.error.message); process.exit(2); }
  const mk = async (l, role) => {
    const u = (await svc.auth.admin.createUser({ email: `trk-${l}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
    users.push(u.id);
    if (role) await svc.from("profiles").update({ role }).eq("id", u.id);
    const jar = {};
    const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l2) => l2.forEach((c) => (jar[c.name] = c.value)) } });
    await sb.auth.signInWithPassword({ email: u.email, password: pw });
    return { ...u, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") };
  };
  const admin = await mk("admin", "admin"), user = await mk("user");
  artistId = (await svc.from("artists").insert({ name: `TrkArtist ${tag}` }).select("id").single()).data.id;
  const newId = () => { const id = crypto.randomUUID(); tracks.push(id); return id; };

  // ── upload-url cho bài
  const t1 = newId();
  let r = await post(user.cookie, { trackId: t1, kind: "audio", contentType: "audio/mpeg", size: 100 }); check("upload-url bài: user thường bị chặn", r.status === 403 || r.status === 307, r.status);
  for (const [name, body] of [["wav", { contentType: "audio/wav", size: 100 }], ["ogg", { contentType: "audio/ogg", size: 100 }], ["quá 15 MB", { contentType: "audio/mpeg", size: 16 * 1024 * 1024 }], ["size 0", { contentType: "audio/mpeg", size: 0 }]]) {
    r = await post(admin.cookie, { trackId: t1, kind: "audio", ...body }); check(`upload-url audio: ${name} → 400`, r.status === 400, r.status);
  }
  r = await post(admin.cookie, { trackId: t1, contentType: "audio/mpeg", size: 100 }); check("upload-url: thiếu kind → 400", r.status === 400, r.status);
  r = await post(admin.cookie, { trackId: "nope", kind: "audio", contentType: "audio/mpeg", size: 100 }); check("upload-url: trackId sai định dạng → 400", r.status === 400, r.status);
  r = await post(admin.cookie, { trackId: t1, kind: "cover", contentType: "audio/mpeg", size: 100 }); check("upload-url: kind cover mà gửi file nhạc → 400", r.status === 400, r.status);
  const a1 = await upload(admin.cookie, t1, "audio", "audio/mpeg", mp3);
  check("admin xin URL audio: key tracks/<id>/<uuid>.mp3 + PUT OK", a1.status === 200 && /^tracks\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.mp3$/.test(a1.key) && a1.key.includes(t1) && a1.put === 200, JSON.stringify(a1));
  const got = await fetch(`${R2_PUBLIC_URL}/${a1.key}`, { headers: { Range: "bytes=0-9" } });
  check("nhạc stream được: 206 Range + audio/mpeg + Cache-Control immutable", got.status === 206 && got.headers.get("content-type") === "audio/mpeg" && got.headers.get("cache-control") === CC, `${got.status} ${got.headers.get("content-type")} ${got.headers.get("cache-control")}`);
  const m4a = await upload(admin.cookie, t1, "audio", "audio/mp4", mp3);
  check("m4a (audio/mp4) → key .m4a", m4a.key?.endsWith(".m4a") && m4a.put === 200, JSON.stringify(m4a));
  const c1 = await upload(admin.cookie, t1, "cover", "image/png", png);
  check("ảnh bìa bài: key tracks/<id>/<uuid>.png", c1.status === 200 && c1.key.startsWith(`tracks/${t1}/`) && c1.key.endsWith(".png") && c1.put === 200, JSON.stringify(c1));

  // ── createTrack
  const good = { title: `  Song ${tag} `, artistId, audioKey: a1.key, duration: 187, coverKey: c1.key, lyrics: LRC, lyricsSource: "lrclib" };
  await call("createTrack", [t1, good], admin.cookie);
  let t = await row(t1);
  check("createTrack: manual + public + đúng artist / thời lượng / key / ảnh", t?.source === "manual" && t.is_public === true && t.artist_id === artistId && t.duration === 187 && t.audio_key === a1.key && t.cover_key === c1.key && t.title === `Song ${tag}` && t.owner_id === null, JSON.stringify(t));
  check("createTrack: lyric synced lưu đúng + nguồn lrclib", t?.lyrics === LRC && t.lyrics_source === "lrclib");
  // ── xoá file tạm khi chọn file khác (DELETE /api/upload-url)
  const del = (cookie, body) => fetch(`${base}/api/upload-url`, { method: "DELETE", redirect: "manual", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });
  const tmpA = await upload(admin.cookie, t1, "audio", "audio/mpeg", mp3), tmpC = await upload(admin.cookie, t1, "cover", "image/png", png);
  r = await del(user.cookie, { trackId: t1, kind: "audio", key: tmpA.key }); check("DELETE file tạm: user thường bị chặn, file còn", (r.status === 403 || r.status === 307) && (await alive(tmpA.key)), r.status);
  r = await del(admin.cookie, { trackId: t1, kind: "audio", key: a1.key }); check("DELETE: key đang được bài dùng → 400, file còn", r.status === 400 && (await alive(a1.key)), r.status);
  r = await del(admin.cookie, { trackId: t1, kind: "cover", key: c1.key }); check("DELETE: ảnh bìa đang dùng → 400, file còn", r.status === 400 && (await alive(c1.key)), r.status);
  r = await del(admin.cookie, { trackId: t1, kind: "audio", key: tmpC.key }); check("DELETE: kind audio mà key là ảnh → 400, file còn", r.status === 400 && (await alive(tmpC.key)), r.status);
  r = await del(admin.cookie, { trackId: newId(), kind: "audio", key: tmpA.key }); check("DELETE: key của bài khác → 400, file còn", r.status === 400 && (await alive(tmpA.key)), r.status);
  for (const key of [`tracks/${t1}/../x.mp3`, "tracks/x.mp3", 5, undefined]) { r = await del(admin.cookie, { trackId: t1, kind: "audio", key }); check(`DELETE: key lạ ${JSON.stringify(key)} → 400`, r.status === 400, r.status); }
  r = await del(admin.cookie, { trackId: t1, kind: "audio", key: tmpA.key }); check("DELETE: file nhạc tạm của đúng bài → 200, xoá khỏi R2", r.status === 200 && !(await alive(tmpA.key)), r.status);
  r = await del(admin.cookie, { trackId: t1, kind: "cover", key: tmpC.key }); check("DELETE: ảnh bìa tạm của đúng bài → 200, xoá khỏi R2", r.status === 200 && !(await alive(tmpC.key)), r.status);
  r = await del(admin.cookie, { kind: "audio", key: a1.key }); check("DELETE: thiếu đích → 400", r.status === 400, r.status);
  check("file đang dùng vẫn nguyên sau các lần xoá", (await alive(a1.key)) && (await alive(c1.key)));

  const bad = async (label, id, input, who = admin) => { await call("createTrack", [id, input], who.cookie); check(`createTrack: ${label} → không tạo`, !(await row(id))); };
  await bad("user thường", newId(), { ...good, audioKey: (await upload(admin.cookie, tracks.at(-1), "audio", "audio/mpeg", mp3)).key }, user);
  const b2 = newId(); await bad("thiếu file nhạc", b2, { ...good, audioKey: undefined });
  const b3 = newId(); await bad("audio key của bài khác", b3, { ...good, audioKey: a1.key });
  const b4 = newId(); await bad("artist không tồn tại", b4, { ...good, audioKey: (await upload(admin.cookie, b4, "audio", "audio/mpeg", mp3)).key, coverKey: undefined, artistId: crypto.randomUUID() });
  const b5 = newId(); await bad("lyric > 50 KB", b5, { ...good, audioKey: (await upload(admin.cookie, b5, "audio", "audio/mpeg", mp3)).key, coverKey: undefined, lyrics: "x".repeat(51201) });
  const b6 = newId(); await bad("tên rỗng", b6, { ...good, audioKey: (await upload(admin.cookie, b6, "audio", "audio/mpeg", mp3)).key, coverKey: undefined, title: "  " });
  const t2 = newId();
  const a2 = await upload(admin.cookie, t2, "audio", "audio/mpeg", mp3);
  await call("createTrack", [t2, { title: `Plain ${tag}`, artistId, audioKey: a2.key, duration: 61, lyrics: "just words\r\nmore words", lyricsSource: undefined }], admin.cookie);
  t = await row(t2); check("createTrack: lyric plain, nguồn thiếu → manual, CRLF chuẩn hoá, không ảnh", t?.lyrics === "just words\nmore words" && t.lyrics_source === "manual" && t.cover_key === null);
  const t3 = newId(); const a3 = await upload(admin.cookie, t3, "audio", "audio/mpeg", mp3);
  await call("createTrack", [t3, { title: `NoLyrics ${tag}`, artistId, audioKey: a3.key, duration: 30, lyrics: "  " }], admin.cookie);
  t = await row(t3); check("createTrack: không lyric → lyrics và lyrics_source đều null", t && t.lyrics === null && t.lyrics_source === null);

  // ── trang
  let h = await (await fetch(`${base}/admin/tracks`, { headers: { cookie: admin.cookie } })).text();
  check("trang /admin/tracks liệt kê bài + nghệ sĩ + nút New song", h.includes(`Song ${tag}`) && h.includes(`TrkArtist ${tag}`) && h.includes("New song") && h.includes("Synced"));
  check("trang /admin/tracks có URL phát nhạc (R2 công khai) của từng bài để nút play dùng", h.includes(`${R2_PUBLIC_URL}/${a1.key}`) && h.includes(`${R2_PUBLIC_URL}/${a2.key}`));
  r = await fetch(`${base}/admin/tracks`, { redirect: "manual", headers: { cookie: user.cookie } }); check("user thường → redirect về /", r.status === 307);
  h = await (await fetch(`${base}/artist/${artistId}`, { headers: { cookie: user.cookie } })).text();
  check("user thấy bài trên trang nghệ sĩ, nguồn phát = URL R2 công khai", h.includes(`Song ${tag}`) && h.includes(`${R2_PUBLIC_URL}/${a1.key}`) && h.includes("3:07"));

  // ── updateTrack
  const a1b = await upload(admin.cookie, t1, "audio", "audio/mpeg", Buffer.concat([mp3, Buffer.alloc(50)]));
  await call("updateTrack", [t1, { title: `Song ${tag} v2`, artistId, audioKey: a1b.key, duration: 200, coverKey: undefined, lyrics: LRC, lyricsSource: "lrclib" }], admin.cookie);
  t = await row(t1);
  check("updateTrack: đổi tên, file nhạc mới + thời lượng mới, giữ ảnh", t.title === `Song ${tag} v2` && t.audio_key === a1b.key && t.duration === 200 && t.cover_key === c1.key);
  check("updateTrack: file nhạc cũ bị xoá khỏi R2, mới còn, ảnh còn", !(await alive(a1.key)) && (await alive(a1b.key)) && (await alive(c1.key)));
  await call("updateTrack", [t1, { title: `Song ${tag} v3`, artistId, coverKey: null, lyrics: "", lyricsSource: null }], admin.cookie);
  t = await row(t1);
  check("updateTrack: không gửi file → giữ nhạc; gỡ ảnh → null + xoá R2; xoá lyric → null cả nguồn", t.audio_key === a1b.key && t.cover_key === null && !(await alive(c1.key)) && t.lyrics === null && t.lyrics_source === null);
  const other = otherId = (await svc.from("artists").insert({ name: `TrkOther ${tag}` }).select("id").single()).data.id;
  await call("updateTrack", [t1, { title: `Song ${tag} v3`, artistId: other, lyrics: "", lyricsSource: null }], admin.cookie);
  check("updateTrack: đổi nghệ sĩ", (await row(t1)).artist_id === other);
  await call("updateTrack", [t1, { title: "Hacked", artistId, lyrics: "", lyricsSource: null }], user.cookie);
  check("user thường gọi updateTrack → không đổi gì", (await row(t1)).title === `Song ${tag} v3`);
  await call("updateTrack", [t1, { title: "X", artistId, audioKey: a2.key, duration: 10, lyrics: "" }], admin.cookie);
  t = await row(t1); check("updateTrack: audio key của bài khác bị từ chối → giữ nguyên file + tên", t.audio_key === a1b.key && t.title === `Song ${tag} v3`);

  // bài Suno (không phải nhạc admin) không được sửa / xoá qua màn admin
  const sunoId = newId();
  await svc.from("tracks").insert({ id: sunoId, title: `Suno ${tag}`, owner_id: user.id, audio_key: "https://example.com/s.mp3", duration: 5, source: "suno", is_public: false });
  await call("updateTrack", [sunoId, { title: "Pwned", artistId, lyrics: "" }], admin.cookie);
  await call("deleteTrack", [sunoId], admin.cookie);
  check("bài Suno không sửa / xoá được ở màn admin nhạc", (await row(sunoId))?.title === `Suno ${tag}`);

  // ── deleteTrack
  const { data: pl } = await svc.from("playlists").insert({ owner_id: user.id, name: `P ${tag}` }).select("id").single();
  await svc.from("playlist_tracks").insert({ playlist_id: pl.id, track_id: t2 });
  await svc.from("likes").insert({ user_id: user.id, track_id: t2 });
  await call("deleteTrack", [t2], user.cookie); check("user thường gọi deleteTrack → không xoá", !!(await row(t2)));
  await call("deleteTrack", [t2], admin.cookie);
  check("deleteTrack: xoá bài + file R2, gỡ khỏi playlist + likes, playlist còn", !(await row(t2)) && !(await alive(a2.key)) && !(await svc.from("playlist_tracks").select("track_id").eq("track_id", t2)).data.length && !(await svc.from("likes").select("track_id").eq("track_id", t2)).data.length && !!(await svc.from("playlists").select("id").eq("id", pl.id)).data.length);
  await svc.from("playlists").delete().eq("id", pl.id);
  await call("deleteTrack", [t1], admin.cookie);
  check("deleteTrack bài có file nhạc", !(await row(t1)) && !(await alive(a1b.key)));

  // ── tìm lyric (LRCLIB thật)
  const s = (q, cookie = admin.cookie) => fetch(`${base}/api/lyrics/search?${new URLSearchParams(q)}`, { headers: { cookie }, redirect: "manual" });
  r = await s({ title: "Yellow" }, user.cookie); check("tìm lyric: user thường bị chặn", r.status === 403 || r.status === 307, r.status);
  r = await s({ title: "  " }); check("tìm lyric: thiếu tên → 400", r.status === 400, r.status);
  r = await s({ title: "Yellow", artist: "Coldplay", duration: "269" });
  if (r.status === 502) console.log("SKIP  tìm lyric thật (LRCLIB không phản hồi)");
  else {
    const { hits } = await r.json();
    const firstPlain = hits.findIndex((x) => !x.syncedLyrics);
    check("tìm lyric: 200, ≤ 20 kết quả, mỗi kết quả có lời", r.status === 200 && hits.length > 0 && hits.length <= 20 && hits.every((x) => x.syncedLyrics || x.plainLyrics), r.status);
    check("tìm lyric: mọi Synced đứng trước Plain", firstPlain === -1 || hits.slice(firstPlain).every((x) => !x.syncedLyrics));
    check("tìm lyric: không lộ field thừa (lyricsfile)", hits.every((x) => !("lyricsfile" in x) && !("albumName" in x)));
  }
  r = await s({ title: `zzqqxx nonexistent ${tag}` });
  if (r.status !== 502) check("tìm lyric: không có kết quả → 200 + hits rỗng", r.status === 200 && (await r.json()).hits.length === 0, r.status);
} finally {
  for (const id of tracks) await svc.from("tracks").delete().eq("id", id);
  for (const id of [artistId, otherId]) if (id) await svc.from("artists").delete().eq("id", id); // sau khi xoá bài (FK)
  for (const k of keys) await r2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: k })).catch(() => {});
  for (const id of users) await svc.auth.admin.deleteUser(id);
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
