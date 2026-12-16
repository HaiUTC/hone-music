// Metadata production: title / description / Open Graph / Twitter / robots / sitemap / manifest / icon công khai + title động (artist, playlist, user) — app thật ($BASE, mặc định :3100). Tự dọn.
// Cần `pnpm build && pnpm start -p 3100`. Chạy: node --env-file=.env.local scripts/test-metadata.mjs
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key, R2_PUBLIC_URL } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-meta-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
// UA của bot → metadata nằm trong <head> (không stream), giống crawler thật
const get = async (path, cookie) => { const r = await fetch(`${base}${path}`, { redirect: "manual", headers: { "user-agent": "Twitterbot/1.0", ...(cookie ? { cookie } : {}) } }); return { status: r.status, type: r.headers.get("content-type") ?? "", html: await r.text() }; };
const tagOf = (html, re) => html.match(re)?.[1];
const title = (h) => tagOf(h, /<title>([^<]*)<\/title>/);
const meta = (h, k) => tagOf(h, new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)"`));

const users = [], artists = [], playlists = [];
try {
  // ── trang công khai
  const home = await get("/");
  check("trang chủ (khách): title mặc định", title(home.html) === "Rhythm — Music for everyone", title(home.html));
  check("description có", (meta(home.html, "description") ?? "").length > 50);
  check("viewport + theme-color", meta(home.html, "viewport")?.includes("width=device-width") && meta(home.html, "theme-color") === "#121212");
  check("Open Graph: type / site_name / locale / title / description", meta(home.html, "og:type") === "website" && meta(home.html, "og:site_name") === "Rhythm" && meta(home.html, "og:locale") === "en_US" && meta(home.html, "og:title") === "Rhythm — Music for everyone" && !!meta(home.html, "og:description"));
  check("Open Graph: ảnh 1200×630 URL tuyệt đối", /^https?:\/\//.test(meta(home.html, "og:image") ?? "") && meta(home.html, "og:image:width") === "1200" && meta(home.html, "og:image:height") === "630");
  check("Twitter: summary_large_image + ảnh", meta(home.html, "twitter:card") === "summary_large_image" && /^https?:\/\//.test(meta(home.html, "twitter:image") ?? ""));
  check("og:url + canonical trỏ về trang chủ (Messenger / Zalo cần og:url)", /^https?:\/\/[^/]+\/?$/.test(meta(home.html, "og:url") ?? "") && /<link rel="canonical" href="https?:\/\/[^/"]+\/?"/.test(home.html), meta(home.html, "og:url"));
  check("robots index,follow ở trang chủ", meta(home.html, "robots") === "index, follow");
  check("icon svg + apple-touch-icon + manifest", /<link rel="icon" href="\/icon\.svg/.test(home.html) && /<link rel="apple-touch-icon" href="\/apple-icon/.test(home.html) && home.html.includes('<link rel="manifest" href="/manifest.webmanifest"'));
  check("không còn favicon.ico mặc định của Next", !home.html.includes("favicon.ico"));
  check("không canonical / og:url trỏ nhầm về / ở trang chủ gốc", !/rel="canonical" href="[^"]*\/search/.test(home.html));

  // ── file metadata công khai cho khách (không bị proxy chuyển về đăng nhập)
  for (const [p, type] of [["/robots.txt", "text/plain"], ["/sitemap.xml", "xml"], ["/manifest.webmanifest", "json"], ["/icon.svg", "svg"], ["/apple-icon", "image/png"], ["/opengraph-image", "image/png"], ["/twitter-image", "image/png"]]) {
    const r = await get(p);
    check(`${p}: 200 công khai (${type})`, r.status === 200 && r.type.includes(type), `status=${r.status} type=${r.type}`);
  }
  const robots = (await get("/robots.txt")).html;
  check("robots.txt: chặn /admin /api /auth /invite, có Sitemap", ["/admin", "/api/", "/auth/", "/invite/"].every((p) => robots.includes(`Disallow: ${p}`)) && /Sitemap: https?:\/\/\S+\/sitemap\.xml/.test(robots));
  const man = JSON.parse((await get("/manifest.webmanifest")).html);
  check("manifest: name / start_url / display / màu / icon", man.name === "Rhythm" && man.start_url === "/" && man.display === "standalone" && man.theme_color === "#121212" && man.icons.length >= 2);
  check("sitemap có trang chủ", (await get("/sitemap.xml")).html.includes("<loc>http"));

  // ── noindex cho trang riêng tư (cần đăng nhập)
  const u = (await svc.auth.admin.createUser({ email: `meta-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
  users.push(u.id);
  await svc.from("profiles").update({ display_name: `Meta User ${tag}` }).eq("id", u.id);
  const jar = {};
  const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l) => l.forEach((x) => (jar[x.name] = x.value)) } });
  await sb.auth.signInWithPassword({ email: u.email, password: pw });
  const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");

  const s = await get("/search?q=a", cookie), l = await get("/liked", cookie);
  check("/search: title \"Search • Rhythm\" + noindex", title(s.html) === "Search • Rhythm" && /noindex/.test(meta(s.html, "robots") ?? ""), title(s.html));
  check("/liked: title \"Liked Songs • Rhythm\" + noindex", title(l.html) === "Liked Songs • Rhythm" && /noindex/.test(meta(l.html, "robots") ?? ""), title(l.html));

  // ── title động
  const art = (await svc.from("artists").insert({ name: `Meta Artist ${tag}`, bio: `Bio   of\nmeta ${tag}`, image_key: "x/meta-avatar.webp" }).select("id").single()).data.id; artists.push(art);
  const bare = (await svc.from("artists").insert({ name: `Meta Bare ${tag}` }).select("id").single()).data.id; artists.push(bare);
  const pl = (await svc.from("playlists").insert({ owner_id: u.id, name: `Meta Playlist ${tag}`, description: `About playlist ${tag}`, is_public: true, cover_key: "x/meta-cover.webp" }).select("id").single()).data.id; playlists.push(pl);
  const priv = (await svc.from("playlists").insert({ owner_id: u.id, name: `Meta Private ${tag}`, is_public: false }).select("id").single()).data.id; playlists.push(priv);

  let r = await get(`/artist/${art}`, cookie);
  check("artist: title = tên nghệ sĩ", title(r.html) === `Meta Artist ${tag} • Rhythm`, title(r.html));
  check("artist: description = bio (gọn khoảng trắng)", meta(r.html, "description") === `Bio of meta ${tag}`, meta(r.html, "description"));
  check("artist: og:image / twitter:image = avatar", meta(r.html, "og:image") === `${R2_PUBLIC_URL}/x/meta-avatar.webp` && meta(r.html, "twitter:image") === `${R2_PUBLIC_URL}/x/meta-avatar.webp`);
  check("artist: og:title + canonical riêng", meta(r.html, "og:title") === `Meta Artist ${tag}` && /rel="canonical" href="[^"]*\/artist\//.test(r.html));
  r = await get(`/artist/${bare}`, cookie);
  check("artist không bio: description mặc định theo tên", meta(r.html, "description") === `Listen to Meta Bare ${tag} on Rhythm.`, meta(r.html, "description"));
  r = await get(`/playlist/${pl}`, cookie);
  check("playlist: title + description + ảnh bìa", title(r.html) === `Meta Playlist ${tag} • Rhythm` && meta(r.html, "description") === `About playlist ${tag}` && meta(r.html, "og:image") === `${R2_PUBLIC_URL}/x/meta-cover.webp`, title(r.html));
  check("playlist: og:type music.playlist", meta(r.html, "og:type") === "music.playlist");
  r = await get(`/user/${u.id}`, cookie);
  check("user: title = tên hiển thị, og:type profile", title(r.html) === `Meta User ${tag} • Rhythm` && meta(r.html, "og:type") === "profile", title(r.html));

  // playlist riêng tư của người khác: không lộ tên
  const o = (await svc.auth.admin.createUser({ email: `meta-o-${tag}@example.com`, password: pw, email_confirm: true })).data.user; users.push(o.id);
  const jar2 = {};
  const sb2 = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (x) => x.forEach((y) => (jar2[y.name] = y.value)) } });
  await sb2.auth.signInWithPassword({ email: o.email, password: pw });
  const cookie2 = Object.entries(jar2).map(([k, v]) => `${k}=${v}`).join("; ");
  r = await get(`/playlist/${priv}`, cookie2);
  check("playlist riêng tư của người khác: title không lộ tên + noindex", !r.html.includes(`Meta Private ${tag}`) && /noindex/.test(meta(r.html, "robots") ?? ""), title(r.html));
  r = await get(`/artist/${crypto.randomUUID()}`, cookie);
  check("artist không tồn tại: noindex, không lộ gì", /noindex/.test(meta(r.html, "robots") ?? ""));
} finally {
  for (const id of playlists) await svc.from("playlists").delete().eq("id", id);
  for (const id of artists) await svc.from("artists").delete().eq("id", id);
  for (const id of users) await svc.auth.admin.deleteUser(id);
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
