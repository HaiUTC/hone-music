// /api/artist-info (panel Now playing): tên + bio + ảnh (URL do server dựng), id sai / không có → null, chưa đăng nhập bị chặn. Tự dọn.
// Cần server ở $BASE (mặc định http://localhost:3100). Chạy: node --env-file=.env.local scripts/test-artist-info.mjs
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key, R2_PUBLIC_URL: r2 } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now();
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

let user, withBio, bare;
try {
  user = (await svc.auth.admin.createUser({ email: `ai-${tag}@example.com`, password: "Test-ai-9!x", email_confirm: true })).data.user;
  const jar = {};
  const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l) => l.forEach((c) => (jar[c.name] = c.value)) } });
  await sb.auth.signInWithPassword({ email: user.email, password: "Test-ai-9!x" });
  const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
  withBio = (await svc.from("artists").insert({ name: `Bio ${tag}`, bio: `Bio of ${tag}`, image_key: `artists/_ai${tag}/a.webp` }).select("id").single()).data;
  bare = (await svc.from("artists").insert({ name: `Bare ${tag}` }).select("id").single()).data;
  const get = async (id, c = cookie) => { const r = await fetch(`${base}/api/artist-info?id=${id}`, { headers: c ? { cookie: c } : {}, redirect: "manual" }); return { status: r.status, body: r.status === 200 ? await r.json() : null, loc: r.headers.get("location") }; };

  let r = await get(withBio.id);
  check("nghệ sĩ có bio + ảnh: trả id, tên, bio, URL ảnh đầy đủ do server dựng", r.status === 200 && r.body?.id === withBio.id && r.body.name === `Bio ${tag}` && r.body.bio === `Bio of ${tag}` && r.body.image === `${r2}/artists/_ai${tag}/a.webp`, JSON.stringify(r.body));
  r = await get(bare.id);
  check("nghệ sĩ không bio / ảnh: bio và image là null", r.body?.name === `Bare ${tag}` && r.body.bio === null && r.body.image === null, JSON.stringify(r.body));
  r = await get("00000000-0000-4000-8000-00000000dead");
  check("id không tồn tại → null", r.status === 200 && r.body === null);
  r = await get("not-a-uuid"); check("id sai định dạng → null", r.status === 200 && r.body === null);
  r = await get("1' or '1'='1"); check("chuỗi tiêm lệnh → null, không lỗi", r.status === 200 && r.body === null);
  r = await get(withBio.id, ""); check("chưa đăng nhập → chuyển tới modal đăng nhập", r.status === 307 && (r.loc ?? "").includes("auth=login"), `${r.status} ${r.loc}`);
} catch (e) {
  fails++; console.log(`FAIL  lỗi không mong đợi: ${e?.message ?? e}`);
} finally {
  for (const a of [withBio, bare]) if (a) await svc.from("artists").delete().eq("id", a.id);
  if (user) await svc.auth.admin.deleteUser(user.id);
  console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
}
