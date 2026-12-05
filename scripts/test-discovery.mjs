// Plan 4 trên Supabase THẬT: autoplay (similarQueue), mood queue, AI Playlist, Daily Mix / Discover, Release Radar + RLS (match_tracks bằng pgvector thật).
// Dùng use-case thật với client CỦA USER (anon + đăng nhập) nên RLS áp dụng đúng như app. KHÔNG gọi API AI: embedding là vector GIẢ cố định, `ai` là bản giả.
// Cần migration 0010 + 0012. Chạy: node --env-file=.env.local scripts/test-discovery.mjs
// Dữ liệu tạm đặt tên có ${tag} (Date.now()) + user @example.com; model embedding riêng `test-model-${tag}` nên các RPC vector chỉ thấy dữ liệu của test.
// Dọn trong finally: playlist → bài (kéo theo embedding / tag / lượt nghe / like) → nghệ sĩ → user. Lỗi xoá KHÔNG bị nuốt. Chạy xong: clean-test-data.mjs --fail-if-found.
import "./lib/ts-alias.mjs";
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-disc-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);

const { similarQueue } = await import("../src/use-cases/recommend/similar-queue.ts");
const { moodQueue } = await import("../src/use-cases/recommend/mood-queue.ts");
const { createAiPlaylist } = await import("../src/use-cases/recommend/ai-playlist.ts");
const { buildMixes } = await import("../src/use-cases/recommend/daily-mix.ts");
const { releaseRadarFor } = await import("../src/use-cases/recommend/release-radar-query.ts");

const D = 1536; // = EMBED_DIM
const lit = (a) => `[${a.join(",")}]`;
const vecOf = (dir, i = 0) => { const a = new Array(D).fill(0); a[dir] = 1; a[3] = i * 0.02; return a; };
const MODEL = `test-model-${tag}`;
const DAY = 86_400_000;
const agoIso = (ms) => new Date(Date.now() - ms).toISOString();

const ids = { users: [], artists: [], tracks: [], playlists: [] };
const mkUser = async (label) => {
  const u = (await svc.auth.admin.createUser({ email: `disc-${label}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
  ids.users.push(u.id);
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email: u.email, password: pw });
  if (error) throw error;
  return { id: u.id, c };
};
const must = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };
const ins = async (table, row) => (await must(svc.from(table).insert(row).select("id").single())).id;

const testIds = new Set();
const track = async (name, o) => { const id = await ins("tracks", { title: `Q-${name} ${tag}`, audio_key: `x/${tag}.mp3`, source: "manual", is_public: true, ...o }); ids.tracks.push(id); testIds.add(id); return id; };
const onlyTest = (list) => list.filter((t) => testIds.has(t.id));
const names = (list, m) => onlyTest(list).map((t) => m.get(t.id)).join(",");

try {
  // ── migration đã chạy chưa
  for (const [table, mig] of [["play_events", "0010_events.sql"], ["track_embeddings", "0012_ai_tracks.sql"]]) {
    const p = await svc.from(table).select("*").limit(1); // không dùng head:true (bảng thiếu vẫn không báo lỗi)
    if (p.error) { console.log(`Chưa chạy migration ${mig}:`, p.error.message); process.exit(2); }
  }

  const [P, F, O, Q] = [await mkUser("prem"), await mkUser("free"), await mkUser("other"), await mkUser("fresh")];
  const sub = await svc.rpc("apply_subscription_snapshot", { p_user: P.id, p_plan: "individual", p_interval: "month", p_status: "active", p_period_end: new Date(Date.now() + 30 * DAY).toISOString(), p_cancel_at_period_end: false, p_sub_id: `sub_test_${tag}`, p_event_at: new Date().toISOString() });
  check("chuẩn bị: user Premium có gói", !sub.error, sub.error?.message);

  const [a1, a2, a3, a4] = await Promise.all(["one", "two", "three", "radar"].map(async (n) => { const id = await ins("artists", { name: `Q-${n} ${tag}` }); ids.artists.push(id); return id; }));

  // ── dữ liệu: nhóm chill (hướng 0), nhóm sad (hướng 1), h1 gần nhóm chill nhưng năng lượng cao, n1 chưa có embedding, sp = bài Suno private của O
  const T = {}; // tên → id
  const mk = async (name, o, dir, moods, energy) => {
    T[name] = await track(name, o);
    if (dir !== null) await must(svc.from("track_embeddings").insert({ track_id: T[name], embedding: lit(vecOf(dir, Number(name.replace(/\D/g, "")) || 1)), model: MODEL }));
    if (moods) await must(svc.from("track_ai_tags").insert({ track_id: T[name], moods, energy, source: "llm" }));
  };
  for (const [n, art] of [["c1", a1], ["c2", a1], ["c3", a1], ["c4", a2], ["c5", a2], ["c6", a3]]) await mk(n, { artist_id: art }, 0, ["chill"], 0.3);
  for (const [n, art] of [["s1", a2], ["s2", a2], ["s3", a2], ["s4", a3], ["s5", a3]]) await mk(n, { artist_id: art }, 1, ["sad"], 0.3);
  await mk("h1", { artist_id: a3 }, 0, ["energetic"], 0.9);
  await mk("n1", { artist_id: a1 }, null, ["chill"], 0.3);
  await mk("sp", { owner_id: O.id, source: "suno", is_public: false }, 0, ["chill"], 0.3);
  const NAME = new Map(Object.entries(T).map(([n, id]) => [id, n]));
  const nm = (list) => names(list, NAME);
  const set = (list) => [...new Set(onlyTest(list).map((t) => NAME.get(t.id)))].sort().join(",");

  // ═══ A. similarQueue (autoplay) — match_tracks thật + RLS
  const sim = (user, q) => similarQueue(user.c, user.id, { seed: [], exclude: [], limit: 20, ...q }, { model: MODEL });
  let r = await sim(P, { track: T.c1 });
  const first5 = onlyTest(r).slice(0, 5).map((t) => NAME.get(t.id)).sort().join(",");
  check("autoplay: 5 bài đầu là các bài chill gần c1 nhất (c2..c6)", first5 === "c2,c3,c4,c5,c6", nm(r));
  check("autoplay: không có bài hiện tại (c1)", !r.some((t) => t.id === T.c1));
  check("autoplay: bài lệch năng lượng (h1: 0.9 so với 0.3) bị loại", !r.some((t) => t.id === T.h1));
  check("autoplay RLS: bài Suno private của người khác (sp) KHÔNG được gợi ý", !r.some((t) => t.id === T.sp), nm(r));
  check("autoplay: không lặp id; mỗi bài là ListTrack đủ trường", new Set(r.map((t) => t.id)).size === r.length && r.every((t) => t.title && typeof t.src === "string" && t.duration >= 0));
  check("autoplay: bài chưa có embedding (n1) vẫn có mặt nhờ nhóm dự phòng, và đứng SAU các bài tầng vector", (() => { const o = onlyTest(r).map((t) => NAME.get(t.id)); return o.includes("n1") && o.indexOf("n1") > o.indexOf("c6"); })(), nm(r));

  r = await sim(P, { track: T.n1 });
  check("autoplay khi bài hiện tại CHƯA có embedding (cold start): không lỗi, bài cùng nghệ sĩ + cùng mood (c1..c3) lên đầu", ["c1", "c2", "c3"].includes(nm(r).split(",")[0]) && onlyTest(r).length > 3, nm(r));

  // bài nghe 1h trước bị loại; 48h trước thì không; người khác nghe không ảnh hưởng
  const play = (user, trackId, msAgo) => must(svc.from("play_events").insert({ user_id: user.id, track_id: trackId, session_id: crypto.randomUUID(), played_ms: 90_000, completed: false, counted: true, created_at: agoIso(msAgo) }));
  await play(P, T.c2, 3_600_000); await play(P, T.c3, 48 * 3_600_000); await play(O, T.c4, 3_600_000);
  r = await sim(P, { track: T.c1 });
  check("autoplay: bài đã nghe 1h trước (c2) bị loại", !r.some((t) => t.id === T.c2), nm(r));
  check("autoplay: bài nghe 48h trước (c3) vẫn được gợi ý; người khác nghe c4 không ảnh hưởng", r.some((t) => t.id === T.c3) && r.some((t) => t.id === T.c4));
  r = await sim(P, { track: T.c1, exclude: [T.c5], seed: [T.c6] });
  check("autoplay: `exclude` (c5) và `seed` (c6) bị loại khỏi kết quả", !r.some((t) => t.id === T.c5 || t.id === T.c6), nm(r));
  r = await sim(P, { track: T.c1, limit: 2 });
  check("autoplay: limit 2 → đúng 2 bài", r.length === 2);
  r = await sim(F, { track: T.c1 });
  check("autoplay: lượt nghe của P không ảnh hưởng người khác (F vẫn thấy c2)", r.some((t) => t.id === T.c2));

  // ═══ B. mood queue — chip (không AI)
  const chip = (user, mood, length = 30) => moodQueue(user.c, { kind: "mood", mood, length }, { model: MODEL, ai: null });
  r = await chip(P, "sad");
  check("chip sad: có đủ s1..s5; không có bài mood khác (c*, h1, n1) và không có bài Suno private", ["s1", "s2", "s3", "s4", "s5"].every((n) => r.some((t) => t.id === T[n])) && !["c1", "c2", "c3", "c4", "c5", "c6", "h1", "n1", "sp"].some((n) => r.some((t) => t.id === T[n])), nm(r));
  r = await chip(P, "chill");
  check("chip chill: có c1..c6 + n1 (tag chill); không có sad, h1 (energetic) và sp (RLS)", ["c1", "c2", "c3", "c4", "c5", "c6", "n1"].every((n) => r.some((t) => t.id === T[n])) && !["s1", "s2", "s3", "s4", "s5", "h1", "sp"].some((n) => r.some((t) => t.id === T[n])), nm(r));
  check("chip: không lặp id", new Set(r.map((t) => t.id)).size === r.length);
  r = await chip(O, "chill");
  check("chip RLS: chủ bài Suno (O) thì thấy bài private của mình (sp)", r.some((t) => t.id === T.sp));

  // ═══ C. mood queue — gõ tự do với AI giả (embedding hướng 1, ý định "sad")
  const fakeAi = (dir, intent) => ({ embed: async () => vecOf(dir, 0), intent: async () => intent });
  r = await moodQueue(P.c, { kind: "prompt", prompt: "rainy day", length: 20 }, { model: MODEL, ai: fakeAi(1, { shape: "focus", moods: ["sad"], energyMin: 0, energyMax: 1 }) });
  check("prompt: kết quả đúng 5 bài sad (match_tracks thật; bài chill độ giống < ngưỡng bị bỏ)", set(r) === "s1,s2,s3,s4,s5" && r.length === 5, nm(r));
  r = await moodQueue(P.c, { kind: "prompt", prompt: "orthogonal", length: 20 }, { model: MODEL, ai: fakeAi(7, { shape: "arc", moods: [], energyMin: 0, energyMax: 1 }) });
  check("prompt không liên quan gì (vector trực giao): không có bài nào, không lỗi", r.length === 0, nm(r));

  // ═══ D. AI Playlist — playlist thật + rollback + không đủ bài
  const naming = async () => ({ name: `AI Test ${tag}`, description: "A test playlist." });
  const ownPlaylists = async (user) => (await must(user.c.from("playlists").select("id,name,is_public,owner_id,description"))).filter((p) => p.owner_id === user.id);
  const before = (await ownPlaylists(P)).length;
  const res = await createAiPlaylist(P.c, P.id, { prompt: "rainy day", length: 5 }, { model: MODEL, ai: fakeAi(1, { shape: "arc", moods: [], energyMin: 0, energyMax: 1 }), name: naming });
  if ("id" in res) ids.playlists.push(res.id);
  check("AI playlist: tạo thành công, trả id / tên / số bài", "id" in res && res.name === `AI Test ${tag}` && res.count === 5, J(res));
  if ("id" in res) {
    const pl = (await must(svc.from("playlists").select("*").eq("id", res.id).single()));
    check("AI playlist: playlist PRIVATE của P, có tên + mô tả", pl.owner_id === P.id && pl.is_public === false && pl.name === `AI Test ${tag}` && pl.description === "A test playlist.");
    const pts = await must(P.c.from("playlist_tracks").select("track_id,added_at").eq("playlist_id", res.id).order("added_at"));
    check("AI playlist: 5 bài sad, không lặp, added_at tăng dần (thứ tự được giữ)", pts.length === 5 && new Set(pts.map((x) => NAME.get(x.track_id))).size === 5 && pts.every((x) => /^s\d$/.test(NAME.get(x.track_id))) && pts.every((x, i) => i === 0 || Date.parse(x.added_at) > Date.parse(pts[i - 1].added_at)), J(pts.map((x) => NAME.get(x.track_id))));
    const mem = await must(svc.from("playlist_members").select("user_id").eq("playlist_id", res.id));
    check("AI playlist: P là thành viên (trigger tạo playlist) → sửa được playlist", mem.length === 1 && mem[0].user_id === P.id);
    check("AI playlist RLS: user khác (F) không thấy playlist private này", (await must(F.c.from("playlists").select("id").eq("id", res.id))).length === 0);
  }
  // rollback: ép chèn playlist_tracks lỗi (client "hỏng" chỉ ở bảng playlist_tracks; còn lại là client thật của P)
  const brokenFor = () => ({ from: (t) => (t === "playlist_tracks" ? { insert: async () => ({ error: { message: "forced failure" } }) } : P.c.from(t)), rpc: (...a) => P.c.rpc(...a) });
  const aiArc = fakeAi(1, { shape: "arc", moods: [], energyMin: 0, energyMax: 1 });
  const svcUndo = async (id) => { const r = await svc.from("playlists").delete().eq("id", id).select("id"); return r.error ? { error: r.error } : r.data?.length ? { error: null } : { error: { message: "not found" } }; };
  const brokenName = `AI Rollback ${tag}`;
  const rb = await createAiPlaylist(brokenFor(), P.id, { prompt: "rainy day", length: 5 }, { model: MODEL, ai: aiArc, name: async () => ({ name: brokenName, description: "" }), undo: svcUndo });
  check("AI playlist: chèn bài lỗi + `undo` service role → trả lỗi 'failed' và KHÔNG để lại playlist nào", "error" in rb && rb.code === "failed" && !/clean up/.test(rb.error) && (await must(svc.from("playlists").select("id").eq("name", brokenName))).length === 0, J(rb));
  // hành vi MẶC ĐỊNH trên RLS thật: user thường không xoá được playlist (migration 0002) → phải BÁO LỖI, không im lặng
  const noUndoName = `AI NoUndo ${tag}`;
  const rb2 = await createAiPlaylist(brokenFor(), P.id, { prompt: "rainy day", length: 5 }, { model: MODEL, ai: aiArc, name: async () => ({ name: noUndoName, description: "" }) });
  const leftover = await must(svc.from("playlists").select("id").eq("name", noUndoName));
  check("RLS thật: không có `undo` riêng thì user không xoá được playlist vừa tạo → use-case BÁO LỖI 'couldn't clean up' (không im lặng)", "error" in rb2 && /couldn't clean up/.test(rb2.error) && leftover.length === 1, J(rb2));
  for (const l of leftover) await must(svc.from("playlists").delete().eq("id", l.id)); // dọn phần dư do chính test này cố ý tạo
  const mid = (await ownPlaylists(P)).length;
  const ne = await createAiPlaylist(P.c, P.id, { prompt: "orthogonal", length: 20 }, { model: MODEL, ai: fakeAi(7, { shape: "arc", moods: [], energyMin: 0, energyMax: 1 }), name: naming });
  check("AI playlist: không đủ bài phù hợp → 'not_enough', KHÔNG tạo playlist", "error" in ne && ne.code === "not_enough" && (await ownPlaylists(P)).length === mid && mid === before + 1, J(ne));

  // ═══ E. Daily Mix + Discover
  await must(P.c.from("likes").insert(["c1", "c2", "c3", "s1", "s2"].map((n) => ({ user_id: P.id, track_id: T[n] }))));
  await must(svc.from("likes").insert({ user_id: O.id, track_id: T.c4 }));
  check("RLS: P không đọc được likes của người khác", (await must(P.c.from("likes").select("track_id").eq("user_id", O.id))).length === 0);
  const mixes = await buildMixes(P.c, P.id, { model: MODEL });
  const titles = mixes.map((m) => `${m.kind}:${m.title}`).join();
  check("Daily Mix: Chill Mix = daily-mix-1 (cụm lớn nhất), Sad Mix = daily-mix-2, rồi Discover", titles.startsWith("daily-mix-1:Chill Mix,daily-mix-2:Sad Mix") && mixes.at(-1).kind === "discover", titles);
  const chillMix = mixes.find((m) => m.title === "Chill Mix"), sadMix = mixes.find((m) => m.title === "Sad Mix"), disc = mixes.find((m) => m.kind === "discover");
  check("Chill Mix: ≥ 5 bài, 6 bài test đầu đều thuộc nhóm chill (+ h1 cùng hướng vector), không có bài private của người khác", chillMix.tracks.length >= 5 && onlyTest(chillMix.tracks).slice(0, 6).every((t) => /^(c\d|h1)$/.test(NAME.get(t.id))) && !chillMix.tracks.some((t) => t.id === T.sp), nm(chillMix.tracks));
  check("Sad Mix: ≥ 5 bài, 4 bài test đầu đều thuộc nhóm sad (bài thứ 5+ có thể là bài chill vì trần nghệ sĩ chặn s2 của art2)", sadMix.tracks.length >= 5 && onlyTest(sadMix.tracks).slice(0, 4).every((t) => /^s\d$/.test(NAME.get(t.id))), nm(sadMix.tracks));
  check("trần nghệ sĩ thật: art2 (s1 s2 s3 c4 c5) chiếm tối đa 2 chỗ trong 10 bài đầu của Sad Mix", sadMix.tracks.slice(0, 10).filter((t) => [T.s1, T.s2, T.s3, T.c4, T.c5].includes(t.id)).length <= 2, nm(sadMix.tracks));
  check("mọi mix: không lặp id, ≥ 5 bài, có mô tả nghệ sĩ", mixes.every((m) => m.tracks.length >= 5 && new Set(m.tracks.map((t) => t.id)).size === m.tracks.length && m.description !== ""));
  check("Discover: không có bài đã thích (c1 c2 c3 s1 s2) và không có bài đã nghe gần đây (c2, c3)", !["c1", "c2", "c3", "s1", "s2"].some((n) => disc.tracks.some((t) => t.id === T[n])), nm(disc.tracks));
  check("Discover: có bài mới gần gu (c5, c6)", ["c5", "c6"].some((n) => disc.tracks.some((t) => t.id === T[n])), nm(disc.tracks));
  const fresh = await buildMixes(Q.c, Q.id, { model: MODEL });
  check("người mới (chưa thích / nghe gì): không có Daily Mix, không lỗi (Discover có thể có từ bài mới nhất)", fresh.every((m) => m.kind === "discover"), fresh.map((m) => m.kind).join());

  // ═══ F. Release Radar
  const rr = async (name, daysAgo) => { const id = await track(name, { artist_id: a4 }); await must(svc.from("tracks").update({ created_at: agoIso(daysAgo * DAY) }).eq("id", id)); T[name] = id; NAME.set(id, name); return id; };
  await rr("r1", 3); await rr("r2", 20);
  await must(F.c.from("artist_follows").insert({ user_id: F.id, artist_id: a4 }));
  let rad = await releaseRadarFor(F.c, F.id);
  check("Radar: follow nghệ sĩ → chỉ bài ra trong 14 ngày (r1), không có r2 (20 ngày)", rad.source === "followed" && rad.tracks.map((t) => NAME.get(t.id)).join() === "r1", `${rad.source} ${rad.tracks.map((t) => NAME.get(t.id))}`);
  check("Radar: mô tả nghệ sĩ lấy từ bài", rad.artists.join() === `Q-radar ${tag}`);
  rad = await releaseRadarFor(Q.c, Q.id);
  check("Radar: chưa follow ai → 'new' (bài mới nhất toàn app), không có bài Suno private", rad.source === "new" && rad.tracks.length > 0 && !rad.tracks.some((t) => t.id === T.sp));
  await must(F.c.from("artist_follows").delete().eq("user_id", F.id));
  await must(O.c.from("artist_follows").insert({ user_id: O.id, artist_id: a4 }));
  rad = await releaseRadarFor(F.c, F.id);
  check("Radar: follow của người khác không ảnh hưởng (F đã bỏ follow → 'new')", rad.source === "new");
} finally {
  // con trước cha; lỗi xoá KHÔNG bị nuốt
  const del = async (label, p) => { const { error } = await p; if (error) { fails++; console.log(`FAIL  dọn ${label}: ${error.message}`); } };
  if (ids.playlists.length) await del("playlist", svc.from("playlists").delete().in("id", ids.playlists));
  if (ids.tracks.length) await del("bài (kéo theo embedding / tag / lượt nghe / like)", svc.from("tracks").delete().in("id", ids.tracks));
  if (ids.artists.length) await del("nghệ sĩ", svc.from("artists").delete().in("id", ids.artists));
  for (const id of ids.users) await del("user", svc.auth.admin.deleteUser(id));
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
