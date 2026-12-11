// Daily Mix + Discover (`buildMixes`) với Supabase GIẢ (không DB thật, không AI). Chạy: node scripts/test-daily-mix.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb, fakeMatchTracks, lit } from "./lib/fake-sb.mjs";
const { buildMixes, clearMixPlanCache, mixPlanCacheSize } = await import("../src/use-cases/recommend/daily-mix.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const ids = (m) => m.tracks.map((t) => t.id);
const NOW = new Date("2026-12-05T12:00:00Z");
const ago = (d) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const M = "emb-1";
const V = (dir, i = 0) => { const a = new Array(1536).fill(0); a[dir] = 1; a[3] = i * 0.02; return a; };
let seq = 0;
const T = (id, artist) => ({ id, title: id, audio_key: `tracks/${id}/x.mp3`, cover_key: `c/${id}.jpg`, duration: 100, access: "free", artist_id: artist, owner_id: null, artists: { name: `artist ${artist}` }, created_at: new Date(NOW.getTime() - 10_000_000 + seq++ * 1000).toISOString() });

function world() {
  const tracks = [], embeddings = [], tags = [];
  const add = (prefix, n, dir, mood, withVec = true) => { for (let i = 1; i <= n; i++) { const id = `${prefix}${i}`; tracks.push(T(id, `A-${id}`)); if (withVec) embeddings.push({ track_id: id, model: M, embedding: lit(V(dir, i)) }); if (mood) tags.push({ track_id: id, moods: [mood], energy: 0.4 }); } };
  add("c", 8, 0, "chill"); add("s", 8, 1, "sad"); add("o", 6, 2, null); add("h", 3, 0, "happy", false);
  embeddings.push({ track_id: "ghost", model: M, embedding: lit(V(0, 0)) }); // có embedding nhưng không đọc được (RLS) → phải bị bỏ
  const like = (t, d = 1) => ({ user_id: "u1", track_id: t, created_at: ago(d), tracks: { artist_id: `A-${t}` } });
  return {
    tracks, track_embeddings: embeddings, track_ai_tags: tags,
    likes: [...["c1", "c2", "c3", "c4"].map((t) => like(t)), ...["s1", "s2"].map((t) => like(t)), ...["h1", "h2", "h3"].map((t) => like(t))],
    play_events: [
      { user_id: "u1", track_id: "o1", played_ms: 200000, completed: true, counted: true, created_at: ago(10) }, // nghe 10 ngày trước → không còn "mới"
      { user_id: "u1", track_id: "o2", played_ms: 200000, completed: true, counted: true, created_at: ago(40) }, // 40 ngày → vẫn là "mới"
    ],
    artist_follows: [],
  };
}
const build = (user = "u1", db = world(), opts = { rpc: { match_tracks: fakeMatchTracks } }, now = NOW) => { clearMixPlanCache(); return buildMixes(fakeSb(db, opts), user, { model: M, now }); }; // mỗi tình huống test bắt đầu với đệm trống

const mixes = await build();
const byKind = Object.fromEntries(mixes.map((m) => [m.kind, m]));
check("có Chill Mix (daily-mix-1), Sad Mix (daily-mix-2) và Discover; cụm happy không có embedding bị bỏ, không lỗi", mixes.map((m) => `${m.kind}:${m.title}`).join() === "daily-mix-1:Chill Mix,daily-mix-2:Sad Mix,discover:Discover", mixes.map((m) => `${m.kind}:${m.title}`).join());
check("đánh số liên tục sau khi bỏ cụm không dựng được (Sad = daily-mix-2, không nhảy cóc)", !!byKind["daily-mix-2"] && !byKind["daily-mix-3"]);
check("mỗi mix ≥ 5 bài, không lặp id, đủ trường ListTrack", mixes.every((m) => m.tracks.length >= 5 && new Set(ids(m)).size === m.tracks.length && m.tracks.every((t) => t.title && t.artist && typeof t.src === "string")));
check("Chill Mix: những bài đứng đầu đều thuộc nhóm chill (gần vector tâm)", ids(byKind["daily-mix-1"]).slice(0, 6).every((i) => i.startsWith("c")), ids(byKind["daily-mix-1"]).join());
check("Sad Mix: những bài đứng đầu đều thuộc nhóm sad", ids(byKind["daily-mix-2"]).slice(0, 4).every((i) => i.startsWith("s")), ids(byKind["daily-mix-2"]).join());
check("Chill Mix gồm cả bài đã thích lẫn bài chưa thích cùng chủ đề", ids(byKind["daily-mix-1"]).includes("c1") && ids(byKind["daily-mix-1"]).includes("c5"));
check("không có bài RLS giấu (ghost) ở bất kỳ mix nào", mixes.every((m) => !ids(m).includes("ghost")));
check("mô tả liệt kê nghệ sĩ ('A and B' / 'A, B and more'), có dữ liệu artists", mixes.every((m) => m.description.length > 0 && m.artists.length === m.tracks.length) && /and more$/.test(byKind["daily-mix-1"].description));

const d = byKind.discover;
check("Discover: KHÔNG có bài đã thích", ids(d).every((i) => !world().likes.some((l) => l.track_id === i)), ids(d).join());
check("Discover: loại bài nghe trong 30 ngày (o1), giữ bài nghe 40 ngày trước (o2)", !ids(d).includes("o1") && ids(d).includes("o2"));
check("Discover: ưu tiên bài gần gu (c5, chill chưa thích, có mặt); bài đã thích chưa có embedding (h1–h3) không lọt vào", ids(d).includes("c5") && !ids(d).some((i) => ["h1", "h2", "h3"].includes(i)));

check("cùng ngày, cùng dữ liệu → cùng kết quả", (await build()).map((m) => ids(m).join()).join("|") === mixes.map((m) => ids(m).join()).join("|"));

// người mới (cold start): chưa thích / nghe gì → không có Daily Mix, vẫn có Discover từ bài mới nhất
{
  const r = await build("newbie");
  check("cold start: không Daily Mix, chỉ Discover (≥ 5 bài mới nhất, không lỗi)", r.length === 1 && r[0].kind === "discover" && r[0].tracks.length >= 5, r.map((m) => m.kind).join());
}
check("catalog quá nhỏ (3 bài) → không mix nào (mix < 5 bài không hiện)", await build("newbie", { ...world(), tracks: world().tracks.slice(0, 3), likes: [], play_events: [] }).then((r) => r.length === 0));
check("cụm đã thích nhưng catalog chỉ đủ 4 bài (< 5) → mix không hiện", await (async () => { const w = world(); const keep = new Set(["c1", "c2", "c3", "c4"]); return build("u1", { ...w, tracks: w.tracks.filter((t) => keep.has(t.id)), track_embeddings: w.track_embeddings.filter((e) => keep.has(e.track_id)), likes: w.likes.filter((l) => ["c1", "c2"].includes(l.track_id)), play_events: [] }).then((r) => r.length === 0); })());
check("catalog trống → rỗng, không lỗi", await build("u1", { tracks: [], track_embeddings: [], track_ai_tags: [], likes: [], play_events: [], artist_follows: [] }).then((r) => r.length === 0));
check("model khác (chưa lập chỉ mục): không Daily Mix, Discover vẫn chạy từ bài mới nhất", await buildMixes(fakeSb(world(), { rpc: { match_tracks: fakeMatchTracks } }), "u1", { model: "other", now: NOW }).then((r) => r.length === 1 && r[0].kind === "discover"));

// follow nghệ sĩ cũng là tín hiệu "quen"
check("có follow nghệ sĩ: vẫn đủ 3 mix, Discover vẫn có bài của nghệ sĩ đó nếu chưa nghe (o3)", await (async () => { const db = world(); db.artist_follows.push({ user_id: "u1", artist_id: "A-o3" }); db.tracks.find((t) => t.id === "o3").artist_id = "A-o3"; const r = await build("u1", db); return r.length === 3 && ids(r[2]).includes("o3"); })());
check("lỗi DB được ném ra", await build("u1", world(), { rpc: { match_tracks: fakeMatchTracks }, fail: { likes: "boom" } }).then(() => false, (e) => /boom/.test(e.message)) && await build("u1", world(), { rpc: { match_tracks: fakeMatchTracks }, fail: { match_tracks: "boom2" } }).then(() => false, (e) => /boom2/.test(e.message)));
check("trần nghệ sĩ: một nghệ sĩ có 8 bài chill vẫn chỉ chiếm ≤ 2 chỗ trong 10 bài đầu của Chill Mix", await (async () => { const db = world(); db.tracks.filter((t) => t.id.startsWith("c")).forEach((t) => { t.artist_id = "X"; t.artists = { name: "artist X" }; }); const r = await build("u1", db); const chill = r.find((m) => m.title === "Chill Mix"); return !!chill && chill.tracks.slice(0, 10).filter((t) => t.artist === "artist X").length <= 2; })());
// ── bộ nhớ đệm kế hoạch mix
{
  const rpcCount = (sb) => sb.calls.filter((c) => c === "rpc:match_tracks").length;
  const run = (db, user = "u1", now = NOW, model = M) => { const sb = fakeSb(db, { rpc: { match_tracks: fakeMatchTracks } }); return buildMixes(sb, user, { model, now }).then((m) => ({ m, sb })); };
  const key = (m) => m.map((x) => `${x.kind}:${ids(x).join()}`).join("|");
  clearMixPlanCache();
  const first = await run(world());
  check("lần đầu: gọi match_tracks (mỗi cụm + Discover) và lưu đệm", rpcCount(first.sb) >= 3 && mixPlanCacheSize() === 1, String(rpcCount(first.sb)));
  const second = await run(world());
  check("lần hai cùng gu / cùng ngày: KHÔNG gọi match_tracks nữa, kết quả y hệt", rpcCount(second.sb) === 0 && key(second.m) === key(first.m), String(rpcCount(second.sb)));
  check("lần hai vẫn đọc lại bài qua truy vấn của user (đủ trường ListTrack)", second.m.every((m) => m.tracks.length >= 5 && m.tracks.every((t) => t.title && t.artist)));
  const liked = world(); liked.likes.push({ user_id: "u1", track_id: "c5", created_at: ago(0.5), tracks: { artist_id: "A-c5" } });
  const third = await run(liked);
  check("thích thêm một bài → gu đổi → tính lại (gọi match_tracks), có thêm mục đệm", rpcCount(third.sb) >= 3 && mixPlanCacheSize() === 2);
  const nextDay = await run(world(), "u1", new Date(NOW.getTime() + 86_400_000));
  check("sang ngày mới → tính lại với hạt giống mới", rpcCount(nextDay.sb) >= 3);
  const late = await run(world(), "u1", new Date(NOW.getTime() + 31 * 60_000));
  check("quá 30 phút → tính lại (để 'bài đã nghe' cập nhật)", rpcCount(late.sb) >= 3);
  const twin = world(); twin.likes = twin.likes.map((l) => ({ ...l, user_id: "u2" })); // u2 thích đúng những bài như u1
  clearMixPlanCache(); await run(world());
  const other = await run(twin, "u2");
  check("người dùng khác (cùng bài đã thích) không dùng chung đệm của u1: vẫn tính riêng", rpcCount(other.sb) >= 3 && mixPlanCacheSize() === 2, String(rpcCount(other.sb)));
  clearMixPlanCache();
  const hit = await run(world());
  const hidden = world(); hidden.tracks = hidden.tracks.filter((t) => t.id !== hit.m[0].tracks[0].id); // RLS giấu bài đầu của mix 1
  const after = await run(hidden);
  check("bài bị RLS giấu sau khi lập kế hoạch không lọt vào mix lấy từ đệm", rpcCount(after.sb) === 0 && after.m.every((m) => !ids(m).includes(hit.m[0].tracks[0].id)));
  clearMixPlanCache();
  for (let i = 0; i < 205; i++) await buildMixes(fakeSb(world(), { rpc: { match_tracks: fakeMatchTracks } }), `user-${i}`, { model: M, now: NOW });
  check("đệm có trần 200 mục (không phình mãi)", mixPlanCacheSize() <= 200, String(mixPlanCacheSize()));
}

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
