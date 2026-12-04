// Theo dõi nghệ sĩ + Your Library + trang nghệ sĩ (banner cover / About riêng) — Supabase thật + app thật ($BASE, mặc định :3100). Tự dọn.
// Cần migration 0007 và `pnpm build && pnpm start -p 3100`. Chạy: node --env-file=.env.local scripts/test-follow.mjs
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key, R2_PUBLIC_URL } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-fol-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node;
const actionId = (name) => Object.entries(manifest).find(([, v]) => v.exportedName === name && v.filename.endsWith("(app)/artist/actions.ts"))?.[0];
const call = async (name, args, cookie, path) => (await fetch(`${base}${path}`, { method: "POST", headers: { "Next-Action": actionId(name), "Content-Type": "text/plain;charset=UTF-8", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(args) })).text();
const page = async (path, cookie) => { const r = await fetch(`${base}${path}`, { redirect: "manual", headers: { cookie } }); return { status: r.status, html: await r.text() }; };

const users = [], playlists = [], artists = [], tracks = [];
try {
  const probe = await svc.from("artist_follows").select("user_id").limit(1);
  if (probe.error) { console.log("Chưa chạy migration 0007_library.sql:", probe.error.message); process.exit(2); }

  const mk = async (l) => {
    const u = (await svc.auth.admin.createUser({ email: `fol-${l}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
    users.push(u.id);
    const c = createClient(url, anon, { auth: { persistSession: false } });
    await c.auth.signInWithPassword({ email: u.email, password: pw });
    const jar = {};
    const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l2) => l2.forEach((x) => (jar[x.name] = x.value)) } });
    await sb.auth.signInWithPassword({ email: u.email, password: pw });
    return { id: u.id, c, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") };
  };
  const [A, B] = [await mk("a"), await mk("b")];
  const R2 = (k) => `${R2_PUBLIC_URL}/${k}`;
  const artist = async (name, keys = {}) => { const id = (await svc.from("artists").insert({ name: `${name} ${tag}`, bio: `Bio of ${name} ${tag}`, ...keys }).select("id").single()).data.id; artists.push(id); return id; };
  const uid = () => crypto.randomUUID();
  // artist đủ 3 ảnh khác nhau / chỉ avatar / chỉ avatar + cover (key giả theo đúng dạng, không cần file thật: chỉ kiểm HTML)
  const full = { image_key: "x/avatar-full.webp", cover_key: "x/cover-full.webp", about_key: "x/about-full.webp" };
  const X = await artist("Full", full), Y = await artist("Plain", { image_key: "x/avatar-plain.webp" }), Z = await artist("CoverOnly", { image_key: "x/avatar-co.webp", cover_key: "x/cover-co.webp" }), N = await artist("NoImg");
  const fo = async (u) => (await u.c.from("artist_follows").select("artist_id")).data ?? [];

  // ── RLS
  check("theo dõi nghệ sĩ → được", !(await A.c.from("artist_follows").insert({ user_id: A.id, artist_id: X })).error);
  check("theo dõi trùng → lỗi 23505 (action coi như xong)", (await A.c.from("artist_follows").insert({ user_id: A.id, artist_id: X })).error?.code === "23505");
  check("theo dõi nghệ sĩ không tồn tại → bị chặn (FK)", !!(await A.c.from("artist_follows").insert({ user_id: A.id, artist_id: uid() })).error);
  check("không theo dõi thay người khác (user_id ≠ mình) → bị chặn", !!(await B.c.from("artist_follows").insert({ user_id: A.id, artist_id: Y })).error);
  check("người khác không thấy danh sách theo dõi của mình", (await fo(B)).length === 0 && (await fo(A)).length === 1);
  await B.c.from("artist_follows").delete().eq("user_id", A.id);
  check("người khác không xoá được lượt theo dõi của mình", (await fo(A)).length === 1);

  // ── Server Action qua app thật
  await call("followArtist", [Y], A.cookie, `/artist/${Y}`);
  check("action followArtist: theo dõi", (await fo(A)).some((r) => r.artist_id === Y));
  await call("followArtist", [Y], A.cookie, `/artist/${Y}`);
  check("action followArtist lặp lại: vẫn 1 hàng, không lỗi", (await fo(A)).filter((r) => r.artist_id === Y).length === 1);
  await call("followArtist", [uid()], A.cookie, `/artist/${Y}`);
  await call("followArtist", ["not-a-uuid"], A.cookie, `/artist/${Y}`);
  await call("followArtist", [Z], undefined, `/artist/${Y}`);
  check("action followArtist: nghệ sĩ không tồn tại / id sai / chưa đăng nhập → không tạo hàng", (await svc.from("artist_follows").select("user_id").in("user_id", [A.id, B.id])).data.length === 2);
  await call("unfollowArtist", [Y], A.cookie, `/artist/${Y}`);
  check("action unfollowArtist: bỏ theo dõi", (await fo(A)).every((r) => r.artist_id !== Y));
  await call("unfollowArtist", [Y], A.cookie, `/artist/${Y}`);
  check("action unfollowArtist lặp lại: không lỗi", (await fo(A)).length === 1);

  // ── nút Follow / Following trên trang nghệ sĩ
  let pg = await page(`/artist/${Y}`, A.cookie);
  check("chưa theo dõi → nút \"Follow\"", />Follow</.test(pg.html) && !/>Following</.test(pg.html));
  pg = await page(`/artist/${X}`, A.cookie);
  check("đã theo dõi → nút \"Following\"", />Following</.test(pg.html));
  pg = await page(`/artist/${X}`, B.cookie);
  check("người khác thấy \"Follow\" (không bị dính trạng thái của A)", />Follow</.test(pg.html) && !/>Following</.test(pg.html));
  check("khách (chưa đăng nhập) bị chuyển về modal đăng nhập", (await page(`/artist/${X}`)).status === 307);

  // ── Your Library: nghệ sĩ trộn với playlist theo mới nhất trước
  const pl = (await svc.from("playlists").insert({ owner_id: A.id, name: `Mine ${tag}` }).select("id").single()).data.id; playlists.push(pl);
  await new Promise((r) => setTimeout(r, 50));
  await A.c.from("artist_follows").insert({ user_id: A.id, artist_id: Z });
  // kiểm Library ở /liked (chỉ có sidebar); trang chủ còn hàng "Artists" liệt kê mọi nghệ sĩ nên không dùng được
  let home = await page("/liked", A.cookie);
  const iZ = home.html.indexOf(`CoverOnly ${tag}`), iX = home.html.indexOf(`Full ${tag}`), iP = home.html.indexOf(`Mine ${tag}`);
  check("Library có nghệ sĩ đã theo dõi, phụ đề \"Artist\"", iZ > 0 && iX > 0 && home.html.includes("Artist"));
  check("Library chưa theo dõi thì không có (Plain)", !home.html.includes(`Plain ${tag}`));
  check("Library: mới nhất trước (CoverOnly theo dõi sau Mine → đứng trước Mine; Full theo dõi trước Mine → đứng sau)", iZ < iP && iP < iX, `Z=${iZ} P=${iP} X=${iX}`);
  check("ảnh nghệ sĩ trong Library là avatar (không phải cover)", home.html.includes(R2("x/avatar-full.webp")) && !home.html.includes(R2("x/cover-full.webp")));
  home = await page("/liked", B.cookie);
  check("Library của người khác không có nghệ sĩ của A", !home.html.includes(`Full ${tag}`) && !home.html.includes(`CoverOnly ${tag}`));

  // ── 3 ảnh trên trang nghệ sĩ: hero = cover, About = ảnh about riêng; thiếu thì dùng avatar
  const bg = (u) => `background-image:url(${u})`;
  pg = await page(`/artist/${X}`, B.cookie);
  check("đủ 3 ảnh: banner dùng cover, About dùng about_cover (khác ảnh trên)", pg.html.includes(`src="${R2("x/cover-full.webp")}"`) && pg.html.includes(bg(R2("x/about-full.webp"))) && !pg.html.includes(bg(R2("x/avatar-full.webp"))));
  check("đủ 3 ảnh: avatar không bị dùng làm banner", !pg.html.includes(`src="${R2("x/avatar-full.webp")}"`) || pg.html.includes(`src="${R2("x/cover-full.webp")}"`));
  pg = await page(`/artist/${Z}`, B.cookie);
  check("chỉ có cover: banner = cover, About rơi về avatar", pg.html.includes(`src="${R2("x/cover-co.webp")}"`) && pg.html.includes(bg(R2("x/avatar-co.webp"))) && !pg.html.includes(bg(R2("x/cover-co.webp"))));
  pg = await page(`/artist/${Y}`, B.cookie);
  check("chỉ có avatar: banner = avatar phóng to + mờ, About = avatar (nghệ sĩ cũ không bị vỡ)", pg.html.includes(`src="${R2("x/avatar-plain.webp")}"`) && pg.html.includes("blur-2xl") && pg.html.includes(bg(R2("x/avatar-plain.webp"))));
  pg = await page(`/artist/${N}`, B.cookie);
  check("không có ảnh nào: trang vẫn hiện (banner xám), có tên + nút Follow", pg.status === 200 && pg.html.includes(`NoImg ${tag}`) && />Follow</.test(pg.html) && !pg.html.includes("blur-2xl"));

  // ── xoá nghệ sĩ → lượt theo dõi xoá theo, biến khỏi Library
  await svc.from("artists").delete().eq("id", Z);
  check("xoá nghệ sĩ → lượt theo dõi bị xoá theo", (await svc.from("artist_follows").select("user_id").eq("artist_id", Z)).data.length === 0);
  home = await page("/liked", A.cookie);
  check("… và biến khỏi Library", !home.html.includes(`CoverOnly ${tag}`) && home.html.includes(`Full ${tag}`));
} finally {
  for (const id of tracks) await svc.from("tracks").delete().eq("id", id);
  for (const id of playlists) await svc.from("playlists").delete().eq("id", id);
  for (const id of artists) await svc.from("artists").delete().eq("id", id);
  for (const id of users) await svc.auth.admin.deleteUser(id);
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
