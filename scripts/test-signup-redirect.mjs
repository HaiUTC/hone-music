// Link xác nhận email có giữ `next` (vd. link mời) không: Supabase phải chấp nhận redirectTo lồng nhau, không đổi về Site URL. Tự dọn.
// Chạy: node --env-file=.env.local scripts/test-signup-redirect.mjs (Node >= 22.18)
import { createClient } from "@supabase/supabase-js";
import { verifiedPath } from "../src/use-cases/safe-next.ts";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, NEXT_PUBLIC_SITE_URL: site } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now();
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

const ids = [];
try {
  // đúng công thức của action signUp
  const want = (next) => `${site}/auth/callback?next=${encodeURIComponent(verifiedPath(next))}`;
  for (const next of ["/", "/invite/0b6c1e4a-1111-4222-8333-444455556666"]) {
    const { data, error } = await svc.auth.admin.generateLink({ type: "signup", email: `sr-${tag}-${next.length}@example.com`, password: "Test-sr-9!x", options: { redirectTo: want(next) } });
    if (error) { check(`generateLink (${next})`, false, error.message); continue; }
    ids.push(data.user.id);
    const back = new URL(data.properties.action_link).searchParams.get("redirect_to");
    check(`next=${next}: Supabase giữ nguyên redirect_to (không đổi về Site URL)`, back === want(next), `${back} ≠ ${want(next)}`);
    if (next !== "/") {
      const inner = new URL(back).searchParams.get("next"); // searchParams đã giải mã một lần
      check("giải mã ra đúng /auth/verified?next=<link mời>", inner === `/auth/verified?next=${encodeURIComponent(next)}`, inner);
    }
  }
  // đối chứng: URL ngoài danh sách cho phép bị đổi về Site URL → các check trên thật sự chứng minh danh sách cho phép chấp nhận dạng lồng nhau
  const bad = await svc.auth.admin.generateLink({ type: "signup", email: `sr-${tag}-evil@example.com`, password: "Test-sr-9!x", options: { redirectTo: "https://evil.example.com/auth/callback?next=%2Fx" } });
  if (bad.data?.user) ids.push(bad.data.user.id);
  check("đối chứng: URL lạ bị Supabase bỏ (về Site URL)", !!bad.data && new URL(bad.data.properties.action_link).searchParams.get("redirect_to") !== "https://evil.example.com/auth/callback?next=%2Fx");
} catch (e) {
  fails++; console.log(`FAIL  lỗi không mong đợi: ${e?.message ?? e}`);
} finally {
  for (const id of ids) await svc.auth.admin.deleteUser(id);
  console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
}
