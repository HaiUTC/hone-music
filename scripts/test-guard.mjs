// Kiểm tra guard route với session thật. Cần server đang chạy ở $BASE (mặc định http://localhost:3100).
// Chạy: node --env-file=.env.local scripts/test-guard.mjs
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const get = (path, cookie) => fetch(base + path, { redirect: "manual", headers: cookie ? { cookie } : {} });
const loc = (r) => new URL(r.headers.get("location") ?? "http://x/", base).pathname;

const email = `guard-${Date.now()}@example.com`, password = "Test-guard-9!x";
const { data: u } = await svc.auth.admin.createUser({ email, password, email_confirm: true });
try {
  const jar = {};
  const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l) => l.forEach((c) => (jar[c.name] = c.value)) } });
  const { error } = await sb.auth.signInWithPassword({ email, password });
  check("đăng nhập password", !error, error?.message);
  const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");

  let r = await get("/"); let t = await r.text();
  check("chưa đăng nhập: / hiện home của khách (không redirect)", r.status === 200 && t.includes("Preview of Hone"), r.status);
  r = await get("/welcome"); check("/welcome không vào trực tiếp được → /", r.status === 307 && loc(r) === "/");
  r = await get("/search"); check("chưa đăng nhập: /search → /login", loc(r) === "/login");
  r = await get("/admin"); check("chưa đăng nhập: /admin → /login", loc(r) === "/login");
  r = await get("/login"); check("chưa đăng nhập: /login mở được", r.status === 200);
  // CSS đã build phải có quy tắc "mọi nút / link bấm được → cursor: pointer"
  const sheets = [...(await r.text()).matchAll(/href="(\/_next\/static\/[^"]+\.css[^"]*)"/g)].map((m) => m[1]);
  const css = (await Promise.all(sheets.map(async (h) => (await fetch(base + h)).text()))).join("\n");
  check("CSS: button / link bấm được đều cursor: pointer (nút khoá thì không)", /button:not\(:disabled\)[^{]*\{[^}]*cursor:\s*pointer/.test(css) && /a\[href\]/.test(css), `${sheets.length} stylesheet`);
  r = await get("/forgot-password"); check("/forgot-password mở được", r.status === 200);
  for (const x of ["/auth/verified", "/auth/password-updated"]) { r = await get(x); check(`${x} mở được khi chưa đăng nhập`, r.status === 200, r.status); }
  r = await get("/", cookie); const html = await r.text();
  check("đã đăng nhập: / mở được + hiện email", r.status === 200 && html.includes(email), r.status);
  r = await get("/login", cookie); check("đã đăng nhập: /login → /", loc(r) === "/");
  r = await get("/admin", cookie); check("user thường: /admin → /", loc(r) === "/");
  await svc.from("profiles").update({ role: "admin" }).eq("id", u.user.id);
  r = await get("/admin", cookie); const adminHtml = await r.text();
  check("admin: /admin vào được (trang chuyển tới /admin/users)", r.status === 200 && adminHtml.includes("/admin/users"), `${r.status} ${loc(r)}`);
  r = await get("/admin/users", cookie); check("admin: /admin/users mở được", r.status === 200, r.status);
  r = await get("/signup?next=%2Finvite%2Fabc"); t = await r.text();
  check("/signup giữ ?next (hidden input) để đăng ký xong quay lại link mời", r.status === 200 && t.includes('name="next" value="/invite/abc"'), r.status);
  r = await get("/signup?next=%2F%2Fevil.com"); t = await r.text();
  check("/signup: next độc hại bị bỏ (ô ẩn về '/', không ô nào mang evil.com)", r.status === 200 && t.includes('name="next" value="/"') && !/name="next" value="[^"]*evil/.test(t), r.status);
  r = await get("/auth/verified?next=%2Finvite%2Fabc"); t = await r.text();
  check("/auth/verified?next=… → nút Log in mang next theo", r.status === 200 && t.includes('href="/login?next=%2Finvite%2Fabc"'), r.status);
  r = await get("/auth/verified?next=https%3A%2F%2Fevil.com"); t = await r.text();
  check("/auth/verified: next ngoài site bị bỏ → /login trơn", r.status === 200 && t.includes('href="/login"') && !/href="[^"]*evil/.test(t), r.status);
  r = await get("/auth/callback?code=bad"); check("callback code sai → /login", loc(r) === "/login");
} finally {
  await svc.auth.admin.deleteUser(u.user.id);
  console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
}
