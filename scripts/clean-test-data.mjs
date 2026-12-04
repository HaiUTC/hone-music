// Dọn dữ liệu do test để sót trên Supabase thật. Mọi test đặt tên có "tag" = Date.now() (13 chữ số) và tạo user @example.com.
// Chạy: node --env-file=.env.local scripts/clean-test-data.mjs [--dry] [--fail-if-found]
//   --dry            chỉ liệt kê, không xoá
//   --fail-if-found  thoát 1 nếu có gì còn sót (test-all dùng để biết test nào rò rỉ)
// Không đụng dữ liệu thật: chỉ xoá tên chứa số 13 chữ số + tài khoản @example.com.
import { createClient } from "@supabase/supabase-js";

const dry = process.argv.includes("--dry"), failIfFound = process.argv.includes("--fail-if-found");
const svc = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const TAG = /\b\d{13}\b/;
const found = [];
const note = (kind, label) => found.push(`${kind}: ${label}`);

// 1. tài khoản test (xoá user → profile → playlist / bài của họ xoá theo)
const { data: { users } } = await svc.auth.admin.listUsers({ perPage: 1000 });
for (const u of users.filter((x) => x.email?.endsWith("@example.com"))) { note("user", u.email); if (!dry) await svc.auth.admin.deleteUser(u.id); }

// 2. playlist / bài / nghệ sĩ còn lại có tên mang tag
const { data: lists } = await svc.from("playlists").select("id,name");
for (const p of (lists ?? []).filter((x) => TAG.test(x.name))) { note("playlist", p.name); if (!dry) await svc.from("playlists").delete().eq("id", p.id); }
const { data: tracks } = await svc.from("tracks").select("id,title");
for (const t of (tracks ?? []).filter((x) => TAG.test(x.title))) { note("track", t.title); if (!dry) await svc.from("tracks").delete().eq("id", t.id); }
const { data: artists } = await svc.from("artists").select("id,name");
for (const a of (artists ?? []).filter((x) => TAG.test(x.name))) {
  note("artist", a.name);
  if (!dry) { await svc.from("tracks").delete().eq("artist_id", a.id); await svc.from("artists").delete().eq("id", a.id); } // FK restrict: xoá bài trước
}

console.log(found.length ? `${dry ? "Còn sót" : "Đã xoá"} ${found.length} mục test:\n  ${found.join("\n  ")}` : "Không có dữ liệu test nào còn sót.");
process.exit(found.length && failIfFound ? 1 : 0);
