// F4: /admin/playlists + setFeatured + migration 0005 (chỉ public mới featured) + ảnh thẻ featured ở Home (tự dọn).
// Cần migration 0005 và `pnpm build && pnpm start -p 3100`. Chạy: node --env-file=.env.local scripts/test-admin-playlists.mjs
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-pl-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node;
const actionId = (name) => Object.entries(manifest).find(([, v]) => v.exportedName === name && v.filename.endsWith("(admin)/admin/playlists/actions.ts"))?.[0];
const call = async (name, args, cookie) => (await fetch(`${base}/admin/playlists`, { method: "POST", headers: { "Next-Action": actionId(name), "Content-Type": "text/plain;charset=UTF-8", cookie }, body: JSON.stringify(args) })).text();
const row = async (id) => (await svc.from("playlists").select("*").eq("id", id).maybeSingle()).data;
const page = async (path, cookie) => (await fetch(base + path, { headers: { cookie } })).text();

const users = [], playlists = [], artists = [], tracks = [];
try {
  // migration 0005 đã chạy chưa? Có rồi thì trigger lặng lẽ giữ is_featured = false trên playlist private (chưa có thì bật được)
  const owner0 = (await svc.auth.admin.createUser({ email: `pl-probe-${tag}@example.com`, password: pw, email_confirm: true })).data.user; users.push(owner0.id);
  const probe = (await svc.from("playlists").insert({ owner_id: owner0.id, name: `Probe ${tag}` }).select("id").single()).data; playlists.push(probe.id);
  await svc.from("playlists").update({ is_featured: true }).eq("id", probe.id);
  if ((await svc.from("playlists").select("is_featured").eq("id", probe.id).single()).data.is_featured) { console.log("Chưa chạy migration 0005_featured_public.sql"); process.exit(2); }

  const mk = async (l, role) => {
    const u = l === "probe" ? owner0 : (await svc.auth.admin.createUser({ email: `pl-${l}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
    if (l !== "probe") users.push(u.id);
    if (role) await svc.from("profiles").update({ role }).eq("id", u.id);
    const jar = {};
    const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l2) => l2.forEach((c) => (jar[c.name] = c.value)) } });
    await sb.auth.signInWithPassword({ email: u.email, password: pw });
    return { ...u, sb, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") };
  };
  const admin = await mk("admin", "admin"), owner = await mk("owner");
  const mkPl = async (name, o = {}) => { const p = (await svc.from("playlists").insert({ owner_id: owner.id, name, ...o }).select("id").single()).data; playlists.push(p.id); return p.id; };

  // ── DB (0005)
  check("DB: update bật featured trên playlist private → trigger giữ featured = false", true);
  const ins = await svc.from("playlists").insert({ owner_id: owner.id, name: `Ins ${tag}`, is_featured: true });
  check("DB: tạo mới private + featured bị check constraint chặn", !!ins.error && ins.error.code === "23514", JSON.stringify(ins.error));
  const pub = await mkPl(`Pub ${tag}`, { is_public: true });
  let r = await svc.from("playlists").update({ is_featured: true }).eq("id", pub);
  check("DB: public + featured được", !r.error && (await row(pub)).is_featured === true);
  r = await owner.sb.from("playlists").update({ is_public: false }).eq("id", pub).select("id,is_public,is_featured");
  check("chủ chuyển playlist featured về private → tự gỡ featured (không lỗi)", !r.error && r.data?.[0]?.is_public === false && r.data?.[0]?.is_featured === false, JSON.stringify(r));
  await owner.sb.from("playlists").update({ is_public: true }).eq("id", pub);
  check("chuyển lại public không tự bật featured", (await row(pub)).is_featured === false);

  // ── setFeatured
  await call("setFeatured", [pub, true], owner.cookie); check("user thường gọi setFeatured → không bật được", (await row(pub)).is_featured === false);
  await call("setFeatured", [pub, true], admin.cookie); check("admin bật featured cho playlist public", (await row(pub)).is_featured === true);
  const priv = await mkPl(`Priv ${tag}`);
  let t = await call("setFeatured", [priv, true], admin.cookie);
  check("admin bật featured cho playlist private → bị từ chối + báo lỗi", t.includes("Only public playlists can be featured") && (await row(priv)).is_featured === false, t.slice(-120));
  await call("setFeatured", ["not-a-uuid", true], admin.cookie); await call("setFeatured", [crypto.randomUUID(), true], admin.cookie);
  await call("setFeatured", [pub, "yes"], admin.cookie); check("id sai / không tồn tại / giá trị không phải boolean → không đổi gì", (await row(pub)).is_featured === true);
  await call("setFeatured", [pub, false], admin.cookie); check("admin tắt featured", (await row(pub)).is_featured === false);

  // ── trang admin
  let h = await page("/admin/playlists", admin.cookie);
  check("/admin/playlists liệt kê playlist (cả private) + chủ + công tắc", h.includes(`Pub ${tag}`) && h.includes(`Priv ${tag}`) && h.includes("Featured:") && h.includes("Only public playlists can be featured"));
  const r2 = await fetch(`${base}/admin/playlists`, { redirect: "manual", headers: { cookie: owner.cookie } }); check("user thường → redirect về /", r2.status === 307);

  // ── ảnh thẻ featured ở Home = ảnh nghệ sĩ của bài đầu tiên
  const img = (n) => `https://example.com/artist-${n}-${tag}.png`;
  const mkArtist = async (name, image_key) => { const a = (await svc.from("artists").insert({ name, image_key }).select("id").single()).data; artists.push(a.id); return a.id; };
  const A1 = await mkArtist(`FirstA ${tag}`, img(1)), A2 = await mkArtist(`SecondA ${tag}`, img(2)), A3 = await mkArtist(`NoImgA ${tag}`, null);
  const mkTrack = async (artist_id, title) => { const x = (await svc.from("tracks").insert({ title, artist_id, audio_key: "https://example.com/a.mp3", duration: 5, source: "manual", is_public: true }).select("id").single()).data; tracks.push(x.id); return x.id; };
  const [t1, t2, t3] = [await mkTrack(A1, `T1 ${tag}`), await mkTrack(A2, `T2 ${tag}`), await mkTrack(A3, `T3 ${tag}`)];
  const feat = async (name, o) => { const id = await mkPl(name, { is_public: true, is_featured: true, ...o }); return id; };
  const addTracks = async (pid, list) => { for (const [i, tid] of list.entries()) await svc.from("playlist_tracks").insert({ playlist_id: pid, track_id: tid, added_at: new Date(Date.now() + i * 1000).toISOString() }); };
  const pA = await feat(`CoverA ${tag}`); await addTracks(pA, [t2, t1]); // bài đầu của A2 → ảnh A2 (dù t1 thêm sau)
  const pB = await feat(`CoverB ${tag}`, { cover_key: `own-${tag}.webp` }); await addTracks(pB, [t3, t1]); // nghệ sĩ bài đầu chưa có ảnh → ảnh riêng, không nhảy sang bài sau
  await feat(`CoverC ${tag}`); // trống, không ảnh → placeholder
  h = await page("/", owner.cookie);
  // thẻ trong mục Featured: <img src="…"/><p class="mt-3 truncate font-bold">TÊN</p> (ảnh nghệ sĩ còn xuất hiện ở mục Artists nên phải so đúng ảnh nằm ngay trước tên thẻ)
  const imageOf = (html, name) => html.match(new RegExp(`<img src="([^"]+)"[^>]*/><p class="mt-3 truncate font-bold">${name}<`))?.[1];
  const hasCard = (html, name) => html.includes(`<p class="mt-3 truncate font-bold">${name}<`);
  check("Home: thẻ featured có ảnh của nghệ sĩ bài ĐẦU TIÊN (theo added_at), không phải bài thêm sau", imageOf(h, `CoverA ${tag}`) === img(2), imageOf(h, `CoverA ${tag}`));
  check("Home: nghệ sĩ bài đầu chưa có ảnh → dùng ảnh bìa riêng của playlist (không nhảy sang bài sau)", imageOf(h, `CoverB ${tag}`) === `${process.env.R2_PUBLIC_URL}/own-${tag}.webp`, imageOf(h, `CoverB ${tag}`));
  check("Home: playlist trống không ảnh vẫn hiện thẻ, không có ảnh (placeholder)", hasCard(h, `CoverC ${tag}`) && imageOf(h, `CoverC ${tag}`) === undefined);
  h = await (await fetch(`${base}/`)).text();
  check("Home khách: cũng dùng ảnh nghệ sĩ bài đầu tiên", imageOf(h, `CoverA ${tag}`) === img(2), imageOf(h, `CoverA ${tag}`));
} finally {
  for (const id of playlists) await svc.from("playlists").delete().eq("id", id);
  for (const id of tracks) await svc.from("tracks").delete().eq("id", id);
  for (const id of artists) await svc.from("artists").delete().eq("id", id);
  for (const id of users) await svc.auth.admin.deleteUser(id);
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
