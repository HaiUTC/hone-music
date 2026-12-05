// AI Playlist (`createAiPlaylist`) với Supabase GIẢ + AI GIẢ (không DB thật, không gọi AI). Chạy: node scripts/test-ai-playlist.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb, fakeMatchTracks, vec, lit } from "./lib/fake-sb.mjs";
const { createAiPlaylist } = await import("../src/use-cases/recommend/ai-playlist.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const NOW = new Date("2026-12-05T12:00:00Z");
const M = "emb-1";
const T = (id, artist, n) => ({ id, title: `Title ${id}`, audio_key: `tracks/${id}/x.mp3`, cover_key: null, duration: 100, access: "free", artist_id: artist, owner_id: null, artists: { name: `artist ${artist}` }, created_at: `2026-11-${String(10 + n).padStart(2, "0")}T00:00:00Z` });
const E = (id, v) => ({ track_id: id, model: M, embedding: lit(v) });
const world = () => ({
  tracks: [T("m1", "A", 1), T("m2", "B", 2), T("m3", "C", 3), T("m4", "D", 4), T("m5", "E", 5), T("m6", "F", 6)],
  track_embeddings: [E("m1", vec(1, 0, 0)), E("m2", vec(0.9, 0.1, 0)), E("m3", vec(0.8, 0.2, 0)), E("m4", vec(0.7, 0.3, 0)), E("m5", vec(0.6, 0.5, 0)), E("m6", vec(0, 0, 1))],
  track_ai_tags: [], playlists: [], playlist_tracks: [], public_profiles: [],
});
const kw = ["m1", "m2", "m3", "m4", "m5", "m6"].map((id, rank) => ({ kind: "song", id, rank }));
const rpc = { match_tracks: fakeMatchTracks, search_catalog: () => kw };
const INTENT = { shape: "arc", moods: [], energyMin: 0, energyMax: 1 };
const ai = { embed: async () => vec(1, 0, 0), intent: async () => INTENT };
const input = { prompt: "rainy night drive", length: 20 };
const make = (db, o = {}) => createAiPlaylist(fakeSb(db, { rpc, ...(o.fail ? { fail: o.fail } : {}) }), "u1", o.input ?? input, { model: M, ai: "ai" in o ? o.ai : ai, name: "name" in o ? o.name : async () => ({ name: "Rainy Drive", description: "Slow songs for the road." }), now: NOW });

{
  const db = world(); const seenNaming = [];
  const r = await make(db, { name: async (p, titles) => (seenNaming.push([p, titles]), { name: "Rainy Drive", description: "Slow songs for the road." }) });
  check("thành công → trả id, tên AI đặt, số bài", "id" in r && r.name === "Rainy Drive" && r.count === 5 && db.playlists[0].id === r.id, JSON.stringify(r));
  check("playlist PRIVATE của người gọi, có tên + mô tả do AI đặt", db.playlists.length === 1 && db.playlists[0].owner_id === "u1" && db.playlists[0].is_public === false && db.playlists[0].name === "Rainy Drive" && db.playlists[0].description === "Slow songs for the road.");
  check("bài đưa vào đúng playlist, không lặp, theo thứ tự added_at tăng dần", (() => { const pt = db.playlist_tracks; const t = pt.map((x) => Date.parse(x.added_at)); return pt.length === 5 && new Set(pt.map((x) => x.track_id)).size === 5 && t.every((x, i) => i === 0 || x > t[i - 1]); })());
  check("bài quá xa (m6, dưới ngưỡng độ giống) không có trong playlist", !db.playlist_tracks.some((x) => x.track_id === "m6"));
  check("AI đặt tên chỉ nhận câu của user + tên các bài đã chọn", seenNaming[0][0] === "rainy night drive" && seenNaming[0][1].length === 5 && seenNaming[0][1].every((t) => t.startsWith("Title ")));
}
check("tôn trọng length: length 5 → đúng 5 bài", await (async () => { const db = world(); await make(db, { input: { prompt: "x y z", length: 5 } }); return db.playlist_tracks.length === 5; })());

for (const [label, name] of [["chưa cấu hình AI đặt tên (null)", null], ["AI đặt tên ném lỗi", async () => { throw new Error("chat down"); }], ["AI đặt tên trả null (rác)", async () => null]]) {
  const db = world(); const r = await make(db, { name });
  check(`${label} → vẫn tạo playlist với tên mặc định 'Mood: …'`, "id" in r && db.playlists[0].name === "Mood: rainy night drive" && db.playlists[0].description === null, JSON.stringify(r));
}

{
  const db = world(); const r = await make(db, { ai: { embed: async () => { throw new Error("down"); }, intent: async () => INTENT } });
  check("AI embed lỗi → rơi về tìm từ khoá, vẫn tạo playlist (đủ 6 bài từ khoá)", "id" in r && db.playlist_tracks.length === 6, JSON.stringify(r));
}
check("chưa cấu hình AI (ai = null) → tìm từ khoá, vẫn tạo", await (async () => { const db = world(); const r = await make(db, { ai: null }); return "id" in r && db.playlists.length === 1; })());

{
  const db = { ...world(), tracks: world().tracks.slice(0, 4), track_embeddings: world().track_embeddings.slice(0, 4) };
  const r = await make(db, { ai: { embed: async () => vec(1, 0, 0), intent: async () => INTENT } });
  const kwOnly = await createAiPlaylist(fakeSb(db, { rpc: { ...rpc, search_catalog: () => kw.slice(0, 4) } }), "u1", input, { model: M, ai: null, name: null, now: NOW });
  check("chỉ có 4 bài phù hợp (< 5) → KHÔNG tạo playlist, báo rõ", "error" in r && r.code === "not_enough" && db.playlists.length === 0 && db.playlist_tracks.length === 0 && "error" in kwOnly && kwOnly.code === "not_enough");
}
{
  const db = world(); const r = await make(db, { fail: { playlist_tracks: { insert: "fk boom" } } });
  check("chèn bài lỗi → rollback: không còn playlist nào, trả lỗi code 'failed'", "error" in r && r.code === "failed" && /fk boom/.test(r.error) && db.playlists.length === 0);
}
check("lỗi DB khi chọn bài được ném ra (không giả vờ thành công)", await make(world(), { fail: { track_ai_tags: "boom" } }).then(() => false, (e) => /boom/.test(e.message)));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
