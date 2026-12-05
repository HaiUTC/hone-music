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

// Bảng của migration mới (0008+) có thể CHƯA tồn tại nếu Alex chưa chạy migration → chỉ bỏ qua đúng lỗi "không có bảng"; lỗi khác vẫn ném ra.
const MISSING = /42P01|PGRST205|does not exist|Could not find the table/;
const okOrMissing = (error) => { if (error && !MISSING.test(`${error.code ?? ""} ${error.message}`)) throw new Error(error.message); return !error; };
const IN = (ids) => `(${ids.join(",")})`;

const { data: { users } } = await svc.auth.admin.listUsers({ perPage: 1000 });
const testUsers = users.filter((x) => x.email?.endsWith("@example.com"));
const { data: lists } = await svc.from("playlists").select("id,name");
const testLists = (lists ?? []).filter((x) => TAG.test(x.name));
const { data: tracks } = await svc.from("tracks").select("id,title");
const testTracks = (tracks ?? []).filter((x) => TAG.test(x.title));
const { data: artists } = await svc.from("artists").select("id,name");
const testArtists = (artists ?? []).filter((x) => TAG.test(x.name));

// 0. Bảng KHÔNG tự dọn khi xoá user / bài (khoá ngoại set null hoặc không có khoá) → xoá TRƯỚC khi xoá user, kẻo mất dấu người của test.
//    stripe_events: id do test tự đặt (evt_ent_<tag>, evt_hack_<tag>, evt_test_<tag>_…).
{
  const { data, error } = await svc.from("stripe_events").select("id");
  if (okOrMissing(error)) {
    const ids = (data ?? []).map((r) => r.id).filter((id) => /^evt_(ent|hack|test)_\d{13}(_|$)/.test(id));
    if (ids.length) { note("stripe_events", `${ids.length} sự kiện test`); if (!dry) okOrMissing((await svc.from("stripe_events").delete().in("id", ids)).error); }
  }
}
//    play_events / share_events / admin_audit: dòng của user test, hoặc (share_events) mở link của bài / nghệ sĩ / playlist test.
{
  const uids = testUsers.map((u) => u.id);
  const entityIds = [...testLists.map((x) => x.id), ...testTracks.map((x) => x.id), ...testArtists.map((x) => x.id)];
  const sweep = async (table, filters) => {
    for (const f of filters) {
      const { data, error } = await svc.from(table).select("id").or(f);
      if (!okOrMissing(error) || !data?.length) continue;
      note(table, `${data.length} dòng test`);
      if (!dry) okOrMissing((await svc.from(table).delete().in("id", data.map((r) => r.id))).error);
    }
  };
  if (uids.length) {
    await sweep("play_events", [`user_id.in.${IN(uids)}`]);
    await sweep("share_events", [`visitor_id.in.${IN(uids)},sharer_id.in.${IN(uids)}`]);
    await sweep("admin_audit", [`admin_id.in.${IN(uids)},target_user.in.${IN(uids)}`]);
  }
  if (entityIds.length) await sweep("share_events", [`entity_id.in.${IN(entityIds)}`]);
}

// 1. tài khoản test (xoá user → profile → playlist / bài / subscriptions / family / ai_usage của họ xoá theo)
for (const u of testUsers) { note("user", u.email); if (!dry) await svc.auth.admin.deleteUser(u.id); }

// 2. playlist / bài / nghệ sĩ còn lại có tên mang tag (track_ai_tags / track_embeddings / lyric_chunks / lyrics_translations / play_events xoá theo bài)
//    (lấy lại danh sách SAU khi xoá user: mục đã bị xoá theo user thì không còn, không tính là "sót")
const left = async (table, col) => ((await svc.from(table).select(`id,${col}`)).data ?? []).filter((x) => TAG.test(x[col]));
const [leftLists, leftTracks, leftArtists] = dry ? [testLists, testTracks, testArtists] : [await left("playlists", "name"), await left("tracks", "title"), await left("artists", "name")];
for (const p of leftLists) { note("playlist", p.name); if (!dry) await svc.from("playlists").delete().eq("id", p.id); }
for (const t of leftTracks) { note("track", t.title); if (!dry) await svc.from("tracks").delete().eq("id", t.id); }
for (const a of leftArtists) {
  note("artist", a.name);
  if (!dry) { await svc.from("tracks").delete().eq("artist_id", a.id); await svc.from("artists").delete().eq("id", a.id); } // FK restrict: xoá bài trước
}

console.log(found.length ? `${dry ? "Còn sót" : "Đã xoá"} ${found.length} mục test:\n  ${found.join("\n  ")}` : "Không có dữ liệu test nào còn sót.");
process.exit(found.length && failIfFound ? 1 : 0);
