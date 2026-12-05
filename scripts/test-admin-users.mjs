// F1: trang /admin/users + Server Action setUserRole / deleteUser với session thật (tự dọn). Cần `pnpm build && pnpm start -p 3100`.
// Chạy: node --env-file=.env.local scripts/test-admin-users.mjs
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-adm-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node;
const actionId = (name, file) => Object.entries(manifest).find(([, v]) => v.exportedName === name && v.filename.endsWith(file))?.[0];
/** Gọi Server Action như trình duyệt: POST + header Next-Action. Trả về chữ của phản hồi RSC. */
const callAction = async (name, file, args, cookie) => {
  const id = actionId(name, file);
  if (!id) throw new Error(`không thấy action ${name}`);
  const r = await fetch(`${base}/admin/users`, { method: "POST", headers: { "Next-Action": id, "Content-Type": "text/plain;charset=UTF-8", cookie }, body: JSON.stringify(args) });
  return r.text();
};
const roleOf = async (id) => (await svc.from("profiles").select("role").eq("id", id).maybeSingle()).data?.role;

const users = [];
try {
  const mk = async (l, role) => {
    const u = (await svc.auth.admin.createUser({ email: `adm-${l}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
    users.push(u.id);
    if (role) await svc.from("profiles").update({ role }).eq("id", u.id);
    const jar = {};
    const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l2) => l2.forEach((c) => (jar[c.name] = c.value)) } });
    await sb.auth.signInWithPassword({ email: u.email, password: pw });
    return { ...u, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") };
  };
  const admin = await mk("admin", "admin"), user = await mk("user"), victim = await mk("victim");
  const file = "(admin)/admin/users/actions.ts";
  const page = (cookie) => fetch(`${base}/admin/users`, { redirect: "manual", headers: { cookie } });

  // trang
  let r = await page(admin.cookie), h = await r.text();
  check("admin: /admin/users 200, thấy email các user + dropdown role", r.status === 200 && h.includes(user.email) && h.includes(victim.email) && h.includes("(you)"), r.status);
  r = await page(user.cookie); check("user thường: /admin/users → redirect về /", r.status === 307 && new URL(r.headers.get("location"), base).pathname === "/");
  r = await fetch(`${base}/admin/users`, { redirect: "manual" }); check("chưa đăng nhập → trang chủ + modal đăng nhập", (() => { const u = new URL(r.headers.get("location") ?? "/", base); return u.pathname + u.search; })() === "/?auth=login&next=%2Fadmin%2Fusers");
  h = await (await fetch(`${base}/`, { headers: { cookie: admin.cookie } })).text();
  check("menu avatar: admin thấy link Admin", h.includes('href="/admin/users"'));
  h = await (await fetch(`${base}/`, { headers: { cookie: user.cookie } })).text();
  check("menu avatar: user thường KHÔNG thấy link Admin", !h.includes('href="/admin/users"'));

  // setUserRole
  let t = await callAction("setUserRole", file, [victim.id, "admin"], user.cookie);
  check("user thường gọi setUserRole → bị chặn (proxy), role không đổi", (await roleOf(victim.id)) === "user");
  t = await callAction("setUserRole", file, [victim.id, "superuser"], admin.cookie);
  check("role không hợp lệ → lỗi", t.includes("Invalid role") && (await roleOf(victim.id)) === "user");
  t = await callAction("setUserRole", file, [admin.id, "user"], admin.cookie);
  check("admin không tự hạ quyền mình", t.includes("own role") && (await roleOf(admin.id)) === "admin");
  t = await callAction("setUserRole", file, [victim.id, "admin"], admin.cookie);
  check("admin nâng user lên admin", (await roleOf(victim.id)) === "admin");
  t = await callAction("setUserRole", file, [victim.id, "user"], admin.cookie);
  check("admin hạ về user", (await roleOf(victim.id)) === "user");

  // deleteUser: dữ liệu của victim phải đi theo
  const { data: pl } = await svc.from("playlists").insert({ owner_id: victim.id, name: `Vic ${tag}` }).select("id").single();
  t = await callAction("deleteUser", file, [victim.id], user.cookie);
  check("user thường gọi deleteUser → bị chặn (proxy), user còn nguyên", (await roleOf(victim.id)) === "user");
  t = await callAction("deleteUser", file, [admin.id], admin.cookie);
  check("admin không tự xoá mình", t.includes("own account") && (await roleOf(admin.id)) === "admin");
  t = await callAction("deleteUser", file, [victim.id], admin.cookie);
  const { data: left } = await svc.from("playlists").select("id").eq("id", pl.id);
  check("admin xoá user → profile + playlist của họ biến mất", (await roleOf(victim.id)) === undefined && !left?.length);
} finally {
  for (const id of users) await svc.auth.admin.deleteUser(id);
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
