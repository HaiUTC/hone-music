// Lưu playlist của người khác (chỉ nghe) + số saves + tổng thời lượng + Library — Supabase thật + app thật ($BASE, mặc định :3100).
// Cần migration 0007 và `pnpm build && pnpm start -p 3100`. Chạy: node --env-file=.env.local scripts/test-saved-playlists.mjs
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-sav-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node;
const actionId = (name) => Object.entries(manifest).find(([, v]) => v.exportedName === name && v.filename.endsWith("(app)/playlist/actions.ts"))?.[0];
const call = async (name, args, cookie, path = "/") => (await fetch(`${base}${path}`, { method: "POST", headers: { "Next-Action": actionId(name), "Content-Type": "text/plain;charset=UTF-8", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(args) })).text();
// app trả not-found bằng nội dung (streaming nên status vẫn 200); noindex chỉ có khi thật sự là not-found
const notFound = (h) => /Couldn(&#x27;|')t find that page/.test(h) && h.includes("noindex");
const page = async (path, cookie) => { const r = await fetch(`${base}${path}`, { redirect: "manual", headers: { cookie } }); return { status: r.status, html: await r.text() }; };

const users = [], playlists = [], tracks = [];
let artistId;
try {
  const probe = await svc.from("saved_playlists").select("user_id").limit(1);
  if (probe.error) { console.log("Chưa chạy migration 0007_library.sql:", probe.error.message); process.exit(2); }

  const mk = async (l, role, meta) => {
    const u = (await svc.auth.admin.createUser({ email: `sav-${l}-${tag}@example.com`, password: pw, email_confirm: true, user_metadata: meta })).data.user;
    users.push(u.id);
    if (role) await svc.from("profiles").update({ role }).eq("id", u.id);
    const c = createClient(url, anon, { auth: { persistSession: false } });
    await c.auth.signInWithPassword({ email: u.email, password: pw });
    const jar = {};
    const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l2) => l2.forEach((x) => (jar[x.name] = x.value)) } });
    await sb.auth.signInWithPassword({ email: u.email, password: pw });
    return { id: u.id, c, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") };
  };
  const [O, A, B, C, H] = [await mk("owner"), await mk("a"), await mk("b"), await mk("c"), await mk("hone", "admin")];

  artistId = (await svc.from("artists").insert({ name: `SavArtist ${tag}` }).select("id").single()).data.id;
  const trk = async (title, duration) => { const id = (await svc.from("tracks").insert({ title: `${title} ${tag}`, artist_id: artistId, audio_key: "k", duration, source: "manual", is_public: true }).select("id").single()).data.id; tracks.push(id); return id; };
  const [t1, t2] = [await trk("One", 187), await trk("Two", 400)];
  const mkList = async (owner, name, isPublic) => { const id = (await svc.from("playlists").insert({ owner_id: owner, name: `${name} ${tag}`, is_public: isPublic }).select("id").single()).data.id; playlists.push(id); return id; };
  const pub = await mkList(O.id, "Pub", true), priv = await mkList(O.id, "Priv", false), hone = await mkList(H.id, "HoneList", true), own = await mkList(A.id, "AOwn", true);
  await svc.from("playlist_tracks").insert([{ playlist_id: pub, track_id: t1 }, { playlist_id: pub, track_id: t2 }]);
  const rows = async (u) => (await u.c.from("saved_playlists").select("playlist_id")).data ?? [];
  const save = (u, pid, uid = u.id) => u.c.from("saved_playlists").insert({ user_id: uid, playlist_id: pid });
  const count = async (u, pid) => Number((await u.c.rpc("playlist_save_count", { pid })).data);

  // ── RLS: ai được lưu gì
  check("lưu playlist public của người khác → được", !(await save(A, pub)).error);
  check("lưu trùng → lỗi 23505 (action coi như xong)", (await save(A, pub)).error?.code === "23505");
  check("lưu playlist private của người khác → bị chặn", !!(await save(A, priv)).error);
  check("lưu playlist của chính mình → bị chặn", !!(await save(A, own)).error);
  check("lưu playlist không tồn tại → bị chặn", !!(await save(A, crypto.randomUUID())).error);
  check("lưu playlist của admin (Rhythm) → được", !(await save(A, hone)).error);
  check("không lưu thay người khác (user_id ≠ mình) → bị chặn", !!(await save(B, pub, A.id)).error);
  check("người khác không thấy các lượt lưu của mình", (await rows(B)).length === 0 && (await rows(A)).length === 2);
  await B.c.from("saved_playlists").delete().eq("user_id", A.id);
  check("người khác không xoá được lượt lưu của mình", (await rows(A)).length === 2);

  // thành viên (qua link mời) không lưu được: đã có quyền sửa
  const code = (await svc.from("playlist_invites").select("code").eq("playlist_id", pub).single()).data.code;
  await B.c.rpc("join_playlist", { invite: code });
  check("thành viên của playlist không lưu được (chỉ người ngoài mới lưu)", !!(await save(B, pub)).error);

  // ── số saves
  check("playlist_save_count: 1 sau khi A lưu", (await count(C, pub)) === 1);
  check("count không tính thành viên / chủ (B là thành viên, O là chủ)", (await count(O, pub)) === 1);
  await save(C, pub);
  check("2 người lưu → 2 (chủ và người ngoài đều thấy)", (await count(O, pub)) === 2 && (await count(A, pub)) === 2);
  check("count chỉ trả số, không lộ ai đã lưu (RPC trả scalar)", typeof (await C.c.rpc("playlist_save_count", { pid: pub })).data === "number");
  check("playlist private của người khác → count 0 (không lộ)", (await count(C, priv)) === 0);
  check("playlist không tồn tại → 0", (await count(C, crypto.randomUUID())) === 0);
  await C.c.from("saved_playlists").delete().eq("playlist_id", pub);
  check("bỏ lưu → giảm còn 1", (await count(O, pub)) === 1 && (await rows(C)).length === 0);

  // ── chỉ nghe: người đã lưu không sửa được gì
  const rename = await A.c.from("playlists").update({ name: "hack" }).eq("id", pub).select("id");
  const addTrack = await A.c.from("playlist_tracks").insert({ playlist_id: pub, track_id: t1 });
  const rmTrack = await A.c.from("playlist_tracks").delete().eq("playlist_id", pub).select("track_id");
  const stillN = (await svc.from("playlist_tracks").select("track_id").eq("playlist_id", pub)).data.length;
  check("người đã lưu KHÔNG đổi tên / thêm / gỡ bài được", !rename.data?.length && !!addTrack.error && !rmTrack.data?.length && stillN === 2);
  check("người đã lưu vẫn đọc được bài (nghe được)", ((await A.c.from("playlist_tracks").select("track_id").eq("playlist_id", pub)).data ?? []).length === 2);

  // ── private hoá → biến khỏi Library, mở public lại → hiện lại; xoá → cascade
  let lib = await page("/", A.cookie);
  check("Library của A có playlist đã lưu (Pub + HoneList, Rhythm hiện tên \"Rhythm\")", lib.html.includes(`Pub ${tag}`) && lib.html.includes(`HoneList ${tag}`) && !lib.html.includes(`Priv ${tag}`) && lib.html.includes("Playlist • Rhythm"));
  await svc.from("playlists").update({ is_public: false }).eq("id", pub);
  lib = await page("/", A.cookie);
  check("chủ chuyển private → playlist biến khỏi Library của người đã lưu", !lib.html.includes(`Pub ${tag}`) && lib.html.includes(`HoneList ${tag}`));
  check("… và A không còn đọc được playlist đó (not-found)", notFound((await page(`/playlist/${pub}`, A.cookie)).html));
  await svc.from("playlists").update({ is_public: true }).eq("id", pub);
  lib = await page("/", A.cookie);
  check("mở public lại → hiện lại trong Library", lib.html.includes(`Pub ${tag}`));

  // ── trang playlist: nút, saves, tổng thời lượng
  const totalLabel = "2 songs, 9 min 47 sec"; // 187 + 400 = 587 s
  let pg = await page(`/playlist/${pub}`, A.cookie);
  check("người ngoài (đã lưu) thấy nút bỏ lưu + saves + tổng thời lượng", pg.html.includes('aria-label="Remove from Your Library"') && pg.html.includes("1 save") && !pg.html.includes("1 saves") && pg.html.includes(totalLabel), totalLabel);
  pg = await page(`/playlist/${pub}`, C.cookie);
  check("người ngoài chưa lưu thấy nút Save", pg.html.includes('aria-label="Save to Your Library"') && !pg.html.includes('aria-label="Remove from Your Library"'));
  pg = await page(`/playlist/${pub}`, O.cookie);
  check("chủ không có nút Save, vẫn thấy saves + tổng thời lượng", !pg.html.includes("Save to Your Library") && pg.html.includes("1 save") && pg.html.includes(totalLabel));
  pg = await page(`/playlist/${pub}`, B.cookie);
  check("thành viên không có nút Save", !pg.html.includes("Save to Your Library") && !pg.html.includes("Remove from Your Library"));
  pg = await page(`/playlist/${hone}`, C.cookie);
  check("playlist của admin: có nút Save (chưa lưu), chủ hiện là Rhythm, A đã lưu → \"1 save\"", pg.html.includes('aria-label="Save to Your Library"') && pg.html.includes("Rhythm") && pg.html.includes("1 save"));
  const none = await mkList(H.id, "HoneNone", true);
  pg = await page(`/playlist/${none}`, C.cookie);
  check("chưa ai lưu → không hiện \"saves\" ở header", pg.html.includes("0 songs") && !/<!-- -->[\d,]+ saves?</.test(pg.html));
  pg = await page(`/playlist/${priv}`, C.cookie);
  check("playlist private của người khác → not-found", notFound(pg.html));
  pg = await page(`/playlist/${priv}`, O.cookie);
  check("chủ xem playlist private: không nút Save, 0 bài → \"0 songs\"", pg.status === 200 && !pg.html.includes("Save to Your Library") && pg.html.includes("0 songs") && !pg.html.includes("0 songs,"));
  await svc.from("saved_playlists").insert([{ user_id: B.id, playlist_id: hone }, { user_id: C.id, playlist_id: hone }, { user_id: O.id, playlist_id: hone }]);
  pg = await page(`/playlist/${hone}`, A.cookie);
  check("saves nhiều → \"4 saves\" (A, B, C, O)", pg.html.includes("4 saves"));
  await svc.from("saved_playlists").delete().eq("playlist_id", hone).neq("user_id", A.id);

  // ── Server Action (qua app thật)
  await call("unsavePlaylist", [hone], A.cookie, `/playlist/${hone}`);
  check("action unsavePlaylist: gỡ lượt lưu", (await rows(A)).every((r) => r.playlist_id !== hone));
  await call("savePlaylist", [hone], A.cookie, `/playlist/${hone}`);
  check("action savePlaylist: lưu playlist public", (await rows(A)).some((r) => r.playlist_id === hone));
  await call("savePlaylist", [hone], A.cookie, `/playlist/${hone}`);
  check("action savePlaylist lặp lại: vẫn 1 hàng, không lỗi", (await rows(A)).filter((r) => r.playlist_id === hone).length === 1);
  await call("savePlaylist", [priv], A.cookie, `/playlist/${hone}`);
  check("action savePlaylist playlist private: không lưu", (await rows(A)).every((r) => r.playlist_id !== priv));
  await call("savePlaylist", [own], A.cookie, `/playlist/${hone}`);
  check("action savePlaylist playlist của mình: không lưu", (await rows(A)).every((r) => r.playlist_id !== own));
  await call("savePlaylist", ["not-a-uuid"], A.cookie, `/playlist/${hone}`);
  await call("savePlaylist", [hone], undefined, `/playlist/${hone}`);
  check("action savePlaylist khi chưa đăng nhập / id sai: không tạo hàng", (await svc.from("saved_playlists").select("user_id").eq("playlist_id", hone)).data.length === 1);

  // ── menu "…" của playlist đã lưu
  pg = await page(`/playlist/${hone}`, A.cookie);
  check("playlist đã lưu có mục \"Remove from Your Library\" ở menu …", pg.html.includes("Remove from Your Library"));

  // ── Liked Songs: tổng thời lượng
  await svc.from("likes").insert([{ user_id: A.id, track_id: t1 }, { user_id: A.id, track_id: t2 }]);
  pg = await page("/liked", A.cookie);
  check("Liked Songs hiện số bài + tổng thời lượng", pg.html.includes(totalLabel));

  // ── xoá playlist → cascade
  await svc.from("playlists").delete().eq("id", hone);
  check("xoá playlist → lượt lưu bị xoá theo", (await svc.from("saved_playlists").select("user_id").eq("playlist_id", hone)).data.length === 0);

  // ── tên hiển thị 1–50 ký tự
  const long = await mk("long", undefined, { full_name: "x".repeat(80) });
  const blank = await mk("blank", undefined, { full_name: "   " });
  const dn = async (u) => (await svc.from("profiles").select("display_name").eq("id", u.id).single()).data?.display_name;
  check("đăng ký với tên Google dài 80 ký tự → cắt còn 50 (không làm hỏng việc tạo tài khoản)", (await dn(long)) === "x".repeat(50));
  check("đăng ký với tên rỗng → dùng phần trước @", (await dn(blank)) === `sav-blank-${tag}`);
  check("user sửa tên 51 ký tự → bị chặn", !!(await A.c.from("profiles").update({ display_name: "y".repeat(51) }).eq("id", A.id)).error);
  check("user sửa tên rỗng / toàn khoảng trắng → bị chặn", !!(await A.c.from("profiles").update({ display_name: "   " }).eq("id", A.id)).error);
  check("user sửa tên 50 ký tự → được", !(await A.c.from("profiles").update({ display_name: "z".repeat(50) }).eq("id", A.id)).error && (await dn(A)) === "z".repeat(50));
} finally {
  for (const id of tracks) await svc.from("tracks").delete().eq("id", id);
  for (const id of playlists) await svc.from("playlists").delete().eq("id", id);
  if (artistId) await svc.from("artists").delete().eq("id", artistId);
  for (const id of users) await svc.auth.admin.deleteUser(id);
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
