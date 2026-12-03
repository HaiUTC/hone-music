// Logic "Add to playlist" / "New playlist" từ một bài, trên Supabase thật. Chạy: node --env-file=.env.local scripts/test-save-track.mjs
import { createClient } from "@supabase/supabase-js";
import { applyTrackSaves, createPlaylistFromTrack } from "../src/use-cases/save-track.ts";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-st-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const ids = { users: [] };
const user = async (l) => {
  const email = `st-${l}-${tag}@example.com`;
  const u = (await svc.auth.admin.createUser({ email, password: pw, email_confirm: true })).data.user; ids.users.push(u.id);
  const c = createClient(url, anon, { auth: { persistSession: false } });
  await c.auth.signInWithPassword({ email, password: pw });
  return { id: u.id, c };
};
const inPl = async (pid, tid) => ((await svc.from("playlist_tracks").select("track_id").eq("playlist_id", pid).eq("track_id", tid)).data ?? []).length === 1;
const liked = async (uid, tid) => ((await svc.from("likes").select("track_id").eq("user_id", uid).eq("track_id", tid)).data ?? []).length === 1;

try {
  const A = await user("a"), B = await user("b");
  const { data: art } = await svc.from("artists").insert({ name: `ST ${tag}` }).select().single(); ids.artist = art.id;
  const mk = async (title, cover_key) => (await svc.from("tracks").insert({ title, artist_id: art.id, audio_key: "k", source: "manual", is_public: true, cover_key }).select().single()).data;
  const t1 = await mk(`Song ${tag}`, "covers/demo.png"), t2 = await mk(`NoCover ${tag}`, null), t3 = await mk("L".repeat(150), null);
  const mkPl = async (c, uid, name) => (await c.from("playlists").insert({ owner_id: uid, name }).select().single()).data;
  const p1 = await mkPl(A.c, A.id, "p1"), p2 = await mkPl(A.c, A.id, "p2"), pB = await mkPl(B.c, B.id, "pB");

  let r = await applyTrackSaves(A.c, A.id, t1.id, { liked: true, add: [p1.id, p2.id], remove: [] });
  check("thích + thêm vào 2 playlist", !r.error && await liked(A.id, t1.id) && await inPl(p1.id, t1.id) && await inPl(p2.id, t1.id), JSON.stringify(r));
  check("touched = các playlist đã đổi", r.touched.length === 2);
  r = await applyTrackSaves(A.c, A.id, t1.id, { liked: true, add: [p1.id], remove: [] });
  check("thêm lại bài đã có → không lỗi", !r.error, JSON.stringify(r));
  r = await applyTrackSaves(A.c, A.id, t1.id, { liked: false, add: [], remove: [p1.id, p2.id] });
  check("bỏ chọn hết → bỏ thích + gỡ khỏi cả 2 playlist", !r.error && !(await liked(A.id, t1.id)) && !(await inPl(p1.id, t1.id)) && !(await inPl(p2.id, t1.id)), JSON.stringify(r));
  r = await applyTrackSaves(A.c, A.id, t1.id, { add: [p1.id], remove: [] });
  check("liked bỏ trống = giữ nguyên trạng thái thích", !r.error && !(await liked(A.id, t1.id)) && await inPl(p1.id, t1.id));
  r = await applyTrackSaves(A.c, A.id, t1.id, { liked: true, add: [pB.id], remove: [] });
  check("thêm vào playlist mình không phải thành viên → lỗi", !!r.error && !(await inPl(pB.id, t1.id)), JSON.stringify(r));
  r = await applyTrackSaves(A.c, A.id, "not-a-uuid", { add: [], remove: [] }); check("id sai định dạng → lỗi", !!r.error);
  r = await applyTrackSaves(A.c, A.id, t1.id, { add: ["x"], remove: [] }); check("id playlist sai định dạng → lỗi", !!r.error);
  r = await applyTrackSaves(A.c, A.id, t1.id, { add: Array(201).fill(p1.id), remove: [] }); check("quá 200 playlist → lỗi", !!r.error);

  const n = await createPlaylistFromTrack(A.c, A.id, t1.id);
  const { data: np } = await svc.from("playlists").select("name,cover_key,owner_id,is_public").eq("id", n.id).single();
  check("New playlist: tên = tên bài, ảnh bìa = ảnh bài, private, chủ là mình", np.name === `Song ${tag}` && np.cover_key === "covers/demo.png" && np.owner_id === A.id && !np.is_public, JSON.stringify(np));
  check("New playlist: đã chứa bài + mình là thành viên", await inPl(n.id, t1.id) && ((await svc.from("playlist_members").select("user_id").eq("playlist_id", n.id).eq("user_id", A.id)).data ?? []).length === 1);
  const n2 = await createPlaylistFromTrack(A.c, A.id, t2.id);
  const { data: np2 } = await svc.from("playlists").select("cover_key").eq("id", n2.id).single();
  check("bài không có ảnh → playlist không có ảnh bìa", np2.cover_key === null);
  const n3 = await createPlaylistFromTrack(A.c, A.id, t3.id);
  const { data: np3 } = await svc.from("playlists").select("name").eq("id", n3.id).single();
  check("tên bài quá dài → cắt còn 100 ký tự", np3.name.length === 100, np3.name.length);
  const bad = await createPlaylistFromTrack(A.c, A.id, "00000000-0000-0000-0000-00000000dead");
  check("bài không tồn tại → lỗi, không tạo playlist rác", !!bad.error && ((await svc.from("playlists").select("id").eq("owner_id", A.id)).data ?? []).length === 5);
} catch (e) { fails++; console.error("ERROR", e); }
finally {
  for (const id of ids.users) await svc.auth.admin.deleteUser(id);
  if (ids.artist) { await svc.from("tracks").delete().eq("artist_id", ids.artist); await svc.from("artists").delete().eq("id", ids.artist); }
  console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
}
