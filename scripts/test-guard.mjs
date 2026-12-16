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
const full = (r) => { const u = new URL(r.headers.get("location") ?? "http://x/", base); return u.pathname + u.search; };
/** thuộc tính ("mode":"login") trong dữ liệu RSC của trang — dấu nháy có thể bị escape. */
const prop = (t, k, v) => new RegExp(`\\\\?"${k}\\\\?":\\\\?"${v}\\\\?"`).test(t);

const email = `guard-${Date.now()}@example.com`, password = "Test-guard-9!x";
const { data: u } = await svc.auth.admin.createUser({ email, password, email_confirm: true });
try {
  const jar = {};
  const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l) => l.forEach((c) => (jar[c.name] = c.value)) } });
  const { error } = await sb.auth.signInWithPassword({ email, password });
  check("đăng nhập password", !error, error?.message);
  const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");

  let r = await get("/"); let t = await r.text();
  check("chưa đăng nhập: / hiện home của khách (không redirect)", r.status === 200 && t.includes("Preview of Rhythm"), r.status);
  r = await get("/welcome"); check("/welcome không vào trực tiếp được → /", r.status === 307 && loc(r) === "/");
  r = await get("/search"); check("chưa đăng nhập: /search → trang chủ + modal đăng nhập, nhớ trang đang vào", full(r) === "/?auth=login&next=%2Fsearch", full(r));
  r = await get("/admin"); check("chưa đăng nhập: /admin → trang chủ + modal đăng nhập", full(r) === "/?auth=login&next=%2Fadmin", full(r));
  r = await get("/login"); check("không còn trang /login: link cũ → /?auth=login", r.status === 307 && full(r) === "/?auth=login", full(r));
  r = await get("/login?next=%2Finvite%2Fabc"); check("/login?next=… (link cũ) giữ next", full(r) === "/?auth=login&next=%2Finvite%2Fabc", full(r));
  r = await get("/signup?next=%2Finvite%2Fabc"); check("không còn trang /signup: link cũ → /?auth=signup, giữ next", r.status === 307 && full(r) === "/?auth=signup&next=%2Finvite%2Fabc", full(r));
  r = await get("/?auth=login&next=%2Finvite%2Fabc"); t = await r.text();
  check("khách ở /?auth=login&next=… → home của khách + modal tự mở với next đó", r.status === 200 && t.includes("Preview of Rhythm") && prop(t, "mode", "login") && prop(t, "next", "/invite/abc"), r.status);
  r = await get("/?auth=signup"); t = await r.text();
  check("/?auth=signup → modal mở ở chế độ đăng ký, next về '/'", prop(t, "mode", "signup") && prop(t, "next", "/"));
  r = await get("/?auth=login&next=%2F%2Fevil.com"); t = await r.text();
  check("modal: next độc hại bị bỏ (về '/')", prop(t, "next", "/") && !/next\\?":\\?"[^"]*evil/.test(t));
  r = await get("/?auth=hack"); t = await r.text();
  check("auth lạ → không mở modal", r.status === 200 && !prop(t, "mode", "hack") && !prop(t, "mode", "login"));
  r = await get("/"); t = await r.text(); check("/ trơn → không tự mở modal", !prop(t, "mode", "login") && !prop(t, "mode", "signup"));
  // CSS đã build phải có quy tắc "mọi nút / link bấm được → cursor: pointer"
  r = await get("/auth/verified");
  const sheets = [...(await r.text()).matchAll(/href="(\/_next\/static\/[^"]+\.css[^"]*)"/g)].map((m) => m[1]);
  const css = (await Promise.all(sheets.map(async (h) => (await fetch(base + h)).text()))).join("\n");
  check("CSS: button / link bấm được đều cursor: pointer (nút khoá thì không)", /button:not\(:disabled\)[^{]*\{[^}]*cursor:\s*pointer/.test(css) && /a\[href\]/.test(css), `${sheets.length} stylesheet`);
  r = await get("/forgot-password"); check("không còn trang /forgot-password: link cũ → modal quên mật khẩu", r.status === 307 && full(r) === "/?auth=forgot", full(r));
  r = await get("/?auth=forgot"); t = await r.text(); check("/?auth=forgot → modal mở ở chế độ quên mật khẩu", r.status === 200 && prop(t, "mode", "forgot"), r.status);
  r = await get("/forgot-password", cookie); check("đã đăng nhập: /forgot-password (link cũ) → /", full(r) === "/");
  for (const x of ["/auth/verified", "/auth/password-updated"]) { r = await get(x); check(`${x} mở được khi chưa đăng nhập`, r.status === 200, r.status); }
  r = await get("/", cookie); const html = await r.text();
  check("đã đăng nhập: / mở được + hiện email", r.status === 200 && html.includes(email), r.status);
  r = await get("/login", cookie); check("đã đăng nhập: /login (link cũ) → /", loc(r) === "/" && full(r) === "/");
  r = await get("/signup", cookie); check("đã đăng nhập: /signup (link cũ) → /", full(r) === "/");
  r = await get("/admin", cookie); check("user thường: /admin → /", loc(r) === "/");
  await svc.from("profiles").update({ role: "admin" }).eq("id", u.user.id);
  r = await get("/admin", cookie); const adminHtml = await r.text();
  check("admin: /admin vào được (trang chuyển tới /admin/users)", r.status === 200 && adminHtml.includes("/admin/users"), `${r.status} ${loc(r)}`);
  r = await get("/admin/users", cookie); check("admin: /admin/users mở được", r.status === 200, r.status);
  r = await get("/auth/verified?next=%2Finvite%2Fabc"); t = await r.text();
  check("/auth/verified?next=… → nút Log in mang next theo", r.status === 200 && t.includes('href="/?auth=login&amp;next=%2Finvite%2Fabc"'), r.status);
  r = await get("/auth/verified?next=https%3A%2F%2Fevil.com"); t = await r.text();
  check("/auth/verified: next ngoài site bị bỏ → nút Log in trơn", r.status === 200 && t.includes('href="/?auth=login"') && !/href="[^"]*evil/.test(t), r.status);
  r = await get("/auth/callback?code=bad"); check("callback code sai → trang chủ + modal đăng nhập", full(r) === "/?auth=login", full(r));
} finally {
  await svc.auth.admin.deleteUser(u.user.id);
  console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
}
