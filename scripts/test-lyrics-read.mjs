// Đường đọc lyric của panel: trình duyệt (anon key + session user thường) đọc `tracks.lyrics`, rồi parse. Tự dọn.
// Chạy: node --env-file=.env.local scripts/test-lyrics-read.mjs (Node >= 22.18)
import { createClient } from "@supabase/supabase-js";
import { activeLine, parseLyrics } from "../src/use-cases/parse-lrc.ts";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-lr-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const LRC = "[ti:Demo]\n[00:05.00]First\n[00:10.50]Second\n[00:20.00]";

let user, artist;
const tracks = [];
try {
  if ((await svc.from("tracks").select("lyrics").limit(1)).error) { console.log("Chưa chạy migration 0004"); process.exit(2); }
  user = (await svc.auth.admin.createUser({ email: `lr-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
  artist = (await svc.from("artists").insert({ name: `LR ${tag}` }).select("id").single()).data;
  const mk = async (title, lyrics, source) => {
    const t = (await svc.from("tracks").insert({ title, artist_id: artist.id, audio_key: `tracks/_lr${tag}/a.mp3`, duration: 30, source: "manual", is_public: true, lyrics, lyrics_source: source }).select("id").single());
    if (t.error) throw new Error(t.error.message);
    tracks.push(t.data.id); return t.data.id;
  };
  const synced = await mk(`Synced ${tag}`, LRC, "lrclib"), none = await mk(`None ${tag}`, null, null);

  const sb = createClient(url, anon, { auth: { persistSession: false } });
  const login = await sb.auth.signInWithPassword({ email: user.email, password: pw });
  check("user thường đăng nhập", !login.error, login.error?.message);
  // đúng câu truy vấn của lyrics-panel
  const read = (id) => sb.from("tracks").select("lyrics,lyrics_source").eq("id", id).maybeSingle();

  let r = await read(synced);
  check("user thường đọc được lyric + nguồn của bài", !r.error && r.data?.lyrics === LRC && r.data.lyrics_source === "lrclib", JSON.stringify(r));
  const p = parseLyrics(r.data.lyrics);
  check("lyric đọc về parse được: synced, 3 dòng (dòng cuối rỗng)", p.synced && p.lines.length === 3 && p.lines[2].text === "", JSON.stringify(p));
  check("đang ở 12 s → dòng 'Second'; 25 s → dòng rỗng (tắt sáng); 2 s → chưa có dòng", p.lines[activeLine(p.lines, 12)].text === "Second" && p.lines[activeLine(p.lines, 25)].text === "" && activeLine(p.lines, 2) === -1);
  r = await read(none);
  check("bài không lyric → lyrics null (panel hiện 'No lyrics')", !r.error && r.data?.lyrics === null && r.data.lyrics_source === null, JSON.stringify(r));
  r = await read("00000000-0000-0000-0000-000000000000");
  check("id không tồn tại → data null, không lỗi", !r.error && r.data === null, JSON.stringify(r));
} catch (e) {
  fails++; console.log(`FAIL  lỗi không mong đợi: ${e?.message ?? e}`);
} finally {
  for (const id of tracks) await svc.from("tracks").delete().eq("id", id);
  if (artist) await svc.from("artists").delete().eq("id", artist.id);
  if (user) await svc.auth.admin.deleteUser(user.id);
  console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
}
