// Admin hiển thị là "Rhythm" (tên + logo) với người dùng; admin vẫn thấy tên thật ở trang quản trị (tự dọn).
// Cần migration 0006 và `pnpm build && pnpm start -p 3100`. Chạy: node --env-file=.env.local scripts/test-hone-identity.mjs
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-hn-9!x";
const REAL = `Zorro${tag}Realname`, USERNAME = `Plainuser${tag}`;
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
/** 900 ký tự ngay trước tên thành viên (<span class="font-bold">TÊN</span>) trong header playlist: chứa avatar của họ. */
const before = (h, name) => { const i = h.indexOf(`<span class="font-bold">${name}`); return i < 0 ? "" : h.slice(Math.max(0, i - 900), i); };
const page = async (path, cookie) => (await fetch(base + path, { headers: { cookie } })).text();

const users = [], playlists = [];
try {
  const probe = await svc.from("public_profiles").select("is_hone").limit(1);
  if (probe.error) { console.log("Chưa chạy migration 0006_hone_identity.sql:", probe.error.message); process.exit(2); }

  const mk = async (l, role, name) => {
    const u = (await svc.auth.admin.createUser({ email: `hn-${l}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
    users.push(u.id);
    await svc.from("profiles").update({ ...(role && { role }), display_name: name }).eq("id", u.id);
    const jar = {};
    const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l2) => l2.forEach((c) => (jar[c.name] = c.value)) } });
    await sb.auth.signInWithPassword({ email: u.email, password: pw });
    return { ...u, sb, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") };
  };
  const admin = await mk("admin", "admin", REAL), user = await mk("user", null, USERNAME), viewer = await mk("viewer", null, `Viewer${tag}`);
  await svc.from("profiles").update({ avatar_key: `https://example.com/admin-avatar-${tag}.png` }).eq("id", admin.id);
  const mkPl = async (ownerId, name) => { const p = (await svc.from("playlists").insert({ owner_id: ownerId, name, is_public: true }).select("id").single()).data; playlists.push(p.id); return p.id; };
  const adminPl = await mkPl(admin.id, `AdminPl ${tag}`), userPl = await mkPl(user.id, `UserPl ${tag}`);

  // ── view public_profiles
  const view = async (id) => (await viewer.sb.from("public_profiles").select("*").eq("id", id).single()).data;
  const va = await view(admin.id), vu = await view(user.id);
  check("view: admin → tên 'Rhythm', không avatar, is_hone = true", va.display_name === "Rhythm" && va.avatar_key === null && va.is_hone === true, JSON.stringify(va));
  check("view: user thường giữ nguyên tên thật, is_hone = false", vu.display_name === USERNAME && vu.is_hone === false);
  const raw = await viewer.sb.from("profiles").select("display_name").eq("id", admin.id);
  check("người dùng không đọc được hồ sơ thật của admin (RLS)", raw.data.length === 0);

  // ── hàm xem trước lời mời
  const code = async (pid) => (await svc.from("playlist_invites").select("code").eq("playlist_id", pid).single()).data.code;
  const pa = await viewer.sb.rpc("playlist_invite_preview", { invite: await code(adminPl) }), pu = await viewer.sb.rpc("playlist_invite_preview", { invite: await code(userPl) });
  check("lời mời playlist của admin: owner_name = Rhythm", pa.data?.[0]?.owner_name === "Rhythm", JSON.stringify(pa));
  check("lời mời playlist của user: owner_name = tên thật", pu.data?.[0]?.owner_name === USERNAME, JSON.stringify(pu));

  // ── trang
  let h = await page(`/playlist/${adminPl}`, viewer.cookie);
  check("trang playlist của admin: header hiện tên 'Rhythm', KHÔNG lộ tên thật / avatar thật", h.includes('<span class="font-bold">Rhythm') && !h.includes(REAL) && !h.includes(`admin-avatar-${tag}`), h.includes(REAL) ? "lộ tên thật" : "");
  check("trang playlist của admin: avatar là logo Rhythm (nốt nhạc, size-full) thay chữ cái", before(h, "Rhythm").includes("size-full") && before(h, "Rhythm").includes("bg-black") && before(h, "Rhythm").includes("bg-white") && before(h, "Rhythm").includes("<svg"));
  h = await page(`/playlist/${userPl}`, viewer.cookie);
  check("trang playlist của user thường: tên thật + avatar chữ cái, không có logo", h.includes(`<span class="font-bold">${USERNAME}`) && !h.includes('<span class="font-bold">Rhythm') && !before(h, USERNAME).includes("size-full") && before(h, USERNAME).includes(`>${USERNAME[0].toUpperCase()}<`));
  h = await page(`/user/${admin.id}`, viewer.cookie);
  check("trang /user/<admin>: tên 'Rhythm', không lộ tên thật, có logo lớn", h.includes(">Rhythm<") && !h.includes(REAL) && h.includes("size-[232px]") && h.includes("bg-brand"), h.includes(REAL) ? "lộ tên thật" : "");
  h = await page(`/search?q=AdminPl%20${tag}`, viewer.cookie);
  check("tìm kiếm: playlist của admin có subtitle 'Rhythm'", h.includes(`AdminPl ${tag}`) && !h.includes(REAL));
  h = await page("/", viewer.cookie);
  check("Home / sidebar của người xem không lộ tên thật của admin", !h.includes(REAL));

  // ── admin: tên thật ở trang quản trị, và playlist của chính mình
  h = await page("/admin/users", admin.cookie);
  check("/admin/users: admin vẫn thấy tên thật của mình", h.includes(REAL));
  h = await page("/admin/playlists", admin.cookie);
  check("/admin/playlists: cột Owner hiện tên thật (admin quản trị)", h.includes(REAL) && h.includes(USERNAME));
} finally {
  for (const id of playlists) await svc.from("playlists").delete().eq("id", id);
  for (const id of users) await svc.auth.admin.deleteUser(id);
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
