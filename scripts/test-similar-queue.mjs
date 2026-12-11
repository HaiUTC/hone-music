// Autoplay `similarQueue` với Supabase GIẢ (không DB thật, không AI). Chạy: node scripts/test-similar-queue.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb, fakeMatchTracks, vec, lit } from "./lib/fake-sb.mjs";
const { similarQueue } = await import("../src/use-cases/recommend/similar-queue.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const ids = (l) => l.map((t) => t.id);
const NOW = new Date("2026-12-05T12:00:00Z");
const ago = (h) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
const M = "emb-1";
const T = (id, artist, n) => ({ id, title: id, audio_key: `tracks/${id}/x.mp3`, cover_key: null, duration: 100, access: "free", artist_id: artist, owner_id: null, artists: { name: `artist ${artist}` }, created_at: `2026-11-${String(10 + n).padStart(2, "0")}T00:00:00Z` });
const E = (id, v) => ({ track_id: id, model: M, embedding: lit(v) });
const G = (id, moods, energy) => ({ track_id: id, moods, energy });

function world(extra = {}) {
  return {
    tracks: [T("t1", "A", 1), T("t2", "A", 2), T("t3", "A", 3), T("t4", "B", 4), T("t5", "C", 5), T("t7", "B", 6), T("t8", "C", 7), T("t6", "A", 9)],
    // t9 có embedding nhưng KHÔNG đọc được trong bảng tracks (mô phỏng RLS giấu bài)
    track_embeddings: [E("t1", vec(1, 0, 0)), E("t2", vec(0.95, 0.3, 0)), E("t3", vec(0.9, 0.4, 0)), E("t4", vec(0.8, 0, 0.6)), E("t5", vec(0, 1, 0)), E("t7", vec(0.9, 0, 0.3)), E("t8", vec(0.85, 0.2, 0)), E("t9", vec(0.99, 0.05, 0))],
    track_ai_tags: [G("t1", ["chill"], 0.2), G("t2", ["chill"], 0.25), G("t3", ["chill"], 0.3), G("t4", ["dreamy"], 0.35), G("t5", ["sad"], 0.2), G("t7", ["energetic"], 0.9), G("t8", ["chill"], 0.2)],
    play_events: [
      { user_id: "u1", track_id: "t8", created_at: ago(2) },   // nghe 2 giờ trước → bị loại
      { user_id: "u1", track_id: "t5", created_at: ago(48) },  // 48 giờ trước → KHÔNG bị loại
      { user_id: "u2", track_id: "t4", created_at: ago(1) },   // người khác nghe → không ảnh hưởng
    ],
    ...extra,
  };
}
const run = (q, db = world(), model = M) => similarQueue(fakeSb(db, { rpc: { match_tracks: fakeMatchTracks } }), "u1", { track: "t1", seed: [], exclude: [], limit: 10, ...q }, { model, now: NOW });

const base = await run({});
check("bài gần nhất đứng đầu (t2)", base[0]?.id === "t2", ids(base).join());
check("trả đủ các bài hợp lệ: t2 t3 t4 t5 + t6 (không có embedding, lấy từ nhóm dự phòng)", [...ids(base)].sort().join() === "t2,t3,t4,t5,t6", ids(base).join());
check("nhóm dự phòng (t6) nằm SAU các bài tầng vector", ids(base).at(-1) === "t6");
check("không có bài hiện tại", !ids(base).includes("t1"));
check("bài nghe trong 24h (t8) bị loại; bài nghe 48h trước (t5) vẫn được", !ids(base).includes("t8") && ids(base).includes("t5"));
check("sự kiện nghe của NGƯỜI KHÁC không loại bài (t4 vẫn có)", ids(base).includes("t4"));
check("bài lệch năng lượng > 0.35 (t7: 0.9 so với 0.2) bị loại, cũng không lọt qua nhóm dự phòng", !ids(base).includes("t7"));
check("bài RLS giấu (t9, có embedding nhưng không đọc được) bị bỏ, không lỗi", !ids(base).includes("t9"));
check("không lặp id", new Set(ids(base)).size === base.length);
check("mỗi bài là ListTrack đủ trường (title, artist, src, duration)", base.every((t) => t.title && t.artist && typeof t.src === "string" && t.duration === 100));

check("limit = 2 → đúng 2 bài, t2 đầu", await run({ limit: 2 }).then((r) => r.length === 2 && r[0].id === "t2"));
check("exclude [t2] → không có t2, t3 lên đầu", await run({ exclude: ["t2"] }).then((r) => !ids(r).includes("t2") && r[0].id === "t3"));
check("seed [t4] → t4 bị loại khỏi kết quả, vẫn có bài khác", await run({ seed: ["t4"] }).then((r) => !ids(r).includes("t4") && r.length > 0));
check("model khác (chưa lập chỉ mục) → chỉ nhóm dự phòng, không lỗi", await run({}, world(), "other").then((r) => r.length > 0 && new Set(ids(r)).size === r.length));

// bài hiện tại chưa có embedding → toàn bộ từ nhóm dự phòng: cùng nghệ sĩ lên trước
{
  const sb = fakeSb(world(), { rpc: { match_tracks: fakeMatchTracks } });
  const r = await similarQueue(sb, "u1", { track: "t6", seed: [], exclude: [], limit: 10 }, { model: M, now: NOW });
  check("bài hiện tại không có embedding: không gọi match_tracks, cùng nghệ sĩ A (t3, t2, t1) lên trước theo độ mới", !sb.calls.includes("rpc:match_tracks") && ids(r).slice(0, 3).join() === "t3,t2,t1", ids(r).join());
  check("… và không có bài hiện tại / bài nghe 24h", !ids(r).includes("t6") && !ids(r).includes("t8"));
}

// embedding sai số chiều (model cũ / dữ liệu hỏng) bị bỏ như chưa có, không làm vỡ phép tính
{
  const db = world();
  db.track_embeddings.find((e) => e.track_id === "t1").embedding = "[1,0,0]"; // chỉ 3 chiều thay vì 1536
  const sb = fakeSb(db, { rpc: { match_tracks: fakeMatchTracks } });
  const r = await similarQueue(sb, "u1", { track: "t1", seed: [], exclude: [], limit: 5 }, { model: M, now: NOW });
  check("embedding sai số chiều → coi như chưa có: không gọi match_tracks, rơi về nhóm dự phòng", !sb.calls.includes("rpc:match_tracks") && r.length > 0);
}

// trần nghệ sĩ: 4 bài cùng nghệ sĩ A rất gần + 1 bài B xa hơn
{
  const db = {
    tracks: [T("c0", "X", 1), T("a1", "A", 2), T("a2", "A", 3), T("a3", "A", 4), T("a4", "A", 5), T("b1", "B", 6)],
    track_embeddings: [E("c0", vec(1, 0)), E("a1", vec(0.99, 0.01)), E("a2", vec(0.98, 0.02)), E("a3", vec(0.97, 0.03)), E("a4", vec(0.96, 0.04)), E("b1", vec(0.5, 0.5))],
    track_ai_tags: [], play_events: [],
  };
  const r = await run({ track: "c0" }, db);
  const first3 = ids(r).slice(0, 3);
  check("trần nghệ sĩ: ba bài đầu có tối đa 2 bài A và có bài B (đa dạng trước)", first3.filter((i) => i.startsWith("a")).length === 2 && first3.includes("b1"), ids(r).join());
  check("hàng đợi vẫn đủ 5 bài (bù bằng bài A còn lại thay vì ngắn đi), không lặp", r.length === 5 && new Set(ids(r)).size === 5, ids(r).join());
}

// catalog nhỏ / rỗng
{
  const solo = { tracks: [T("t1", "A", 1)], track_embeddings: [E("t1", vec(1, 0, 0))], track_ai_tags: [], play_events: [] };
  check("catalog chỉ có bài hiện tại → mảng rỗng, không lỗi", (await run({}, solo)).length === 0);
  check("catalog trống hoàn toàn → mảng rỗng, không lỗi", (await run({}, { tracks: [], track_embeddings: [], track_ai_tags: [], play_events: [] })).length === 0);
}

// lỗi DB không bị nuốt
{
  let threw = false;
  try { await similarQueue(fakeSb(world(), { rpc: { match_tracks: fakeMatchTracks }, fail: { track_embeddings: "boom" } }), "u1", { track: "t1", seed: [], exclude: [], limit: 5 }, { model: M, now: NOW }); } catch (e) { threw = /boom/.test(e.message); }
  check("lỗi DB được ném ra (không trả mảng rỗng giả vờ thành công)", threw);
}
check("không sửa đầu vào (seed / exclude)", await (async () => { const q = { track: "t1", seed: ["t4"], exclude: ["t2"], limit: 5 }; await similarQueue(fakeSb(world(), { rpc: { match_tracks: fakeMatchTracks } }), "u1", q, { model: M, now: NOW }); return q.seed.join() === "t4" && q.exclude.join() === "t2"; })());
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
