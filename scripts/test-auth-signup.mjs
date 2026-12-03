// Kiểm tra hành vi đăng ký cùng email (chống chiếm tài khoản / lộ email). Dùng Supabase thật.
// Chạy: node --env-file=.env.local scripts/test-auth-signup.mjs
// Email test dùng địa chỉ sandbox của Resend (delivered+…@resend.dev) nên không gửi mail ra ngoài thật.
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const anonClient = () => createClient(url, anon, { auth: { persistSession: false } });
const tag = Date.now();
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const created = [];

try {
  // 1) email MỚI: phải bắt xác nhận email (Confirm email đang bật)
  const fresh = `delivered+hone-new-${tag}@resend.dev`;
  const a = anonClient();
  const r1 = await a.auth.signUp({ email: fresh, password: "Fresh-pass-1!" });
  if (r1.data.user) created.push(r1.data.user.id);
  check("signUp email mới: không lỗi, KHÔNG có session (phải xác nhận email)", !r1.error && r1.data.session === null, JSON.stringify(r1.error));
  check("signUp email mới: tài khoản chưa xác nhận", r1.data.user?.email_confirmed_at == null);
  const login = await anonClient().auth.signInWithPassword({ email: fresh, password: "Fresh-pass-1!" });
  check("chưa xác nhận email thì không đăng nhập được", !!login.error && /confirm/i.test(login.error.message), login.error?.message);

  // 2) email ĐÃ có tài khoản đã xác nhận (giống người đã đăng nhập Google/email trước đó)
  const existing = `delivered+hone-old-${tag}@resend.dev`;
  const { data: old } = await svc.auth.admin.createUser({ email: existing, password: "Original-pass-1!", email_confirm: true });
  created.push(old.user.id);
  const r2 = await anonClient().auth.signUp({ email: existing, password: "Attacker-pass-1!" });
  check("signUp email đã tồn tại: KHÔNG báo lỗi 'đã tồn tại' (không lộ email)", !r2.error, r2.error?.message);
  check("signUp email đã tồn tại: không tạo session", r2.data.session === null);
  const atk = await anonClient().auth.signInWithPassword({ email: existing, password: "Attacker-pass-1!" });
  check("mật khẩu của kẻ đăng ký lại KHÔNG đăng nhập được vào tài khoản có sẵn", !!atk.error, "đăng nhập được!");
  const own = await anonClient().auth.signInWithPassword({ email: existing, password: "Original-pass-1!" });
  check("chủ tài khoản vẫn đăng nhập bằng mật khẩu cũ", !own.error && own.data.user?.id === old.user.id, own.error?.message);
  const { data: list } = await svc.auth.admin.listUsers({ perPage: 200 });
  check("không sinh thêm tài khoản trùng email", list.users.filter((u) => u.email === existing).length === 1);

  // 3) Google: Supabase phải chuyển `prompt=select_account` sang Google (hộp chọn tài khoản) — chỉ kiểm tra bước chuyển hướng, không đăng nhập thật
  const oauth = await anonClient().auth.signInWithOAuth({ provider: "google", options: { skipBrowserRedirect: true, redirectTo: "http://localhost:3000/auth/callback", queryParams: { prompt: "select_account" } } });
  const hop = await fetch(oauth.data.url, { redirect: "manual" });
  const to = hop.headers.get("location") ?? "";
  check("Google: chuyển hướng tới accounts.google.com kèm prompt=select_account", to.startsWith("https://accounts.google.com/") && new URL(to).searchParams.get("prompt") === "select_account", to.slice(0, 120));
} catch (e) { fails++; console.error("ERROR", e); }
finally {
  for (const id of created) await svc.auth.admin.deleteUser(id);
  console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
}
