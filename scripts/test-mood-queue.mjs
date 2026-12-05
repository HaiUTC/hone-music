// Hàng đợi mood `moodQueue` với Supabase GIẢ + AI GIẢ (không DB thật, không gọi AI). Chạy: node scripts/test-mood-queue.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb, fakeMatchTracks, vec, lit } from "./lib/fake-sb.mjs";
const { moodQueue } = await import("../src/use-cases/recommend/mood-queue.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const ids = (l) => l.map((t) => t.id);
const same = (a, b) => [...a].sort().join() === [...b].sort().join();
const M = "emb-1";
const T = (id, artist, n) => ({ id, title: id, audio_key: `tracks/${id}/x.mp3`, cover_key: null, duration: 100, access: "free", artist_id: artist, owner_id: null, artists: { name: `artist ${artist}` }, created_at: `2026-11-${String(10 + n).padStart(2, "0")}T00:00:00Z` });
const E = (id, v) => ({ track_id: id, model: M, embedding: lit(v) });
const G = (id, moods, energy) => ({ track_id: id, moods, energy });

const world = () => ({
  tracks: [T("m1", "A", 1), T("m2", "B", 2), T("m3", "C", 3), T("m4", "D", 4), T("m5", "B", 5), T("m6", "C", 6), T("m9", "A", 7), T("m7", "B", 8), T("m8", "C", 9)],
  track_ai_tags: [G("m1", ["chill"], 0.2), G("m2", ["chill"], 0.3), G("m3", ["dreamy", "chill"], 0.35), G("m4", ["chill"], 0.9), G("m5", ["sad"], 0.3), G("m6", ["energetic"], 0.9), G("m9", ["focus"], 0.3), G("ghost", ["chill"], 0.2)],
  track_embeddings: [E("m1", vec(1, 0, 0)), E("m2", vec(0.9, 0.1, 0)), E("m3", vec(0.8, 0.2, 0)), E("m4", vec(0.7, 0.3, 0)), E("m5", vec(0.6, 0.5, 0)), E("m6", vec(0, 0, 1)), E("m9", vec(0.5, 0.1, 0))],
  play_events: [],
});
const kw = [{ kind: "song", id: "m2", rank: 0 }, { kind: "song", id: "m3", rank: 2 }, { kind: "artist", id: "x", rank: 0 }];
const rpc = { match_tracks: fakeMatchTracks, search_catalog: () => kw };
const chip = (mood, length = 20, db = world()) => moodQueue(fakeSb(db, { rpc }), { kind: "mood", mood, length }, { model: M, ai: null });

// ── chip mood (không AI)
const chill = await chip("chill");
check("chip chill: có mọi bài mang mood chill / dreamy (m1 m2 m3 m4) + bài chưa gắn tag (m7 m8); không có sad / energetic / focus / bài bị RLS giấu", same(ids(chill), ["m1", "m2", "m3", "m4", "m7", "m8"]), ids(chill).join());
check("chip: không lặp id", new Set(ids(chill)).size === chill.length);
check("chip chill, length 3: đúng 3 bài theo đường cong wind-down (m4 cao nhất đầu, m1 thấp nhất cuối)", ids(await chip("chill", 3)).join() === "m4,m2,m1", ids(await chip("chill", 3)).join());
check("chip: length lớn hơn catalog → trả hết, không lỗi", chill.length === 6);
const sad = await chip("sad");
check("chip sad: m5 đứng đầu, kèm bài chưa gắn tag", sad[0].id === "m5" && same(ids(sad), ["m5", "m7", "m8"]), ids(sad).join());
check("chip trên catalog trống → mảng rỗng, không lỗi", (await chip("party", 20, { tracks: [], track_ai_tags: [], track_embeddings: [], play_events: [] })).length === 0);
check("chip: lỗi DB được ném ra", await moodQueue(fakeSb(world(), { rpc, fail: { track_ai_tags: "boom" } }), { kind: "mood", mood: "chill", length: 5 }, { model: M, ai: null }).then(() => false, (e) => /boom/.test(e.message)));

// ── gõ tự do (AI giả)
const seen = [];
const ai = (intent, embedVec = vec(1, 0, 0)) => ({ embed: async (t) => (seen.push(t), embedVec), intent: async () => intent });
const FOCUS = { shape: "focus", moods: ["chill"], energyMin: 0, energyMax: 0.5 };
const prompt = (a, db = world(), length = 20, p = "tập trung học bài") => moodQueue(fakeSb(db, { rpc }), { kind: "prompt", prompt: p, length }, { model: M, ai: a });

const few = await prompt(ai(FOCUS));
check("prompt: gửi đúng câu của user cho embed", seen[0] === "tập trung học bài");
check("prompt: bài quá xa (m6, độ giống 0 < ngưỡng) bị bỏ", !ids(few).includes("m6"));
check("prompt: lọc mood / energy chỉ còn 3 bài (< 5) → bỏ lọc để không làm trống hàng đợi", same(ids(few), ["m1", "m2", "m3", "m4", "m5", "m9"]), ids(few).join());

const more = world();
more.tracks.push(T("m10", "A", 10), T("m11", "B", 11), T("m12", "C", 12));
more.track_ai_tags.push(G("m10", ["chill"], 0.3), G("m11", ["chill"], 0.25), G("m12", ["chill"], 0.4));
more.track_embeddings.push(E("m10", vec(0.95, 0.05, 0)), E("m11", vec(0.85, 0.15, 0)), E("m12", vec(0.75, 0.25, 0)));
const many = await prompt(ai(FOCUS), more);
check("prompt: đủ ≥ 5 bài hợp mood chill + energy ≤ 0.5 → lọc thật (m4 energy 0.9, m5 sad, m9 focus bị loại)", same(ids(many), ["m1", "m2", "m3", "m10", "m11", "m12"]), ids(many).join());
check("prompt: không lặp id, tôn trọng length", new Set(ids(many)).size === many.length && (await prompt(ai(FOCUS), more, 2)).length === 2);

const dflt = await moodQueue(fakeSb(world(), { rpc }), { kind: "prompt", prompt: "gì cũng được", length: 20 }, { model: M, ai: { embed: async () => vec(1, 0, 0), intent: async () => { throw new Error("chat down"); } } });
check("prompt: AI chat lỗi → vẫn trả bài theo embedding (ý định mặc định, không lọc)", same(ids(dflt), ["m1", "m2", "m3", "m4", "m5", "m9"]), ids(dflt).join());

const viaKeyword = async (a) => moodQueue(fakeSb(world(), { rpc }), { kind: "prompt", prompt: "a", length: 20 }, { model: M, ai: a });
check("prompt: AI embed lỗi → rơi về tìm theo từ khoá (chỉ lấy bài, bỏ nghệ sĩ)", same(ids(await viaKeyword({ embed: async () => { throw new Error("down"); }, intent: async () => FOCUS })), ["m2", "m3"]));
check("prompt: chưa cấu hình AI (ai = null) → tìm theo từ khoá", same(ids(await viaKeyword(null)), ["m2", "m3"]));
check("prompt: từ khoá không ra gì → mảng rỗng", (await moodQueue(fakeSb(world(), { rpc: { ...rpc, search_catalog: () => [] } }), { kind: "prompt", prompt: "zzz", length: 5 }, { model: M, ai: null })).length === 0);
check("prompt: lỗi RPC từ khoá được ném ra", await moodQueue(fakeSb(world(), { rpc, fail: { search_catalog: "boom" } }), { kind: "prompt", prompt: "a", length: 5 }, { model: M, ai: null }).then(() => false, (e) => /boom/.test(e.message)));
check("prompt: model khác (chưa lập chỉ mục) → mảng rỗng, không lỗi", (await moodQueue(fakeSb(world(), { rpc }), { kind: "prompt", prompt: "x", length: 5 }, { model: "other", ai: ai(FOCUS) })).length === 0);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
