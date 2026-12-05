// Search Postgres (bỏ dấu / lyric / sai chính tả / RLS) + hạn mức AI + bảng & RPC vector — Supabase thật. Tự dọn.
// Cần migration 0011 + 0012. KHÔNG gọi API AI (vector GIẢ, cố định). Chạy: node --env-file=.env.local scripts/test-search-db.mjs
// Dữ liệu tạm đặt tên có ${tag} (Date.now()) và user @example.com; dọn trong finally: dữ liệu AI → playlist → bài → nghệ sĩ → user (con trước cha), lỗi xoá KHÔNG bị nuốt.
import { createClient } from "@supabase/supabase-js";
import { FOLD_CASES } from "./lib/fold-cases.mjs";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-srch-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);

const D = 1536; // = EMBED_DIM (test-migration-dim giữ 0012 khớp hằng số)
const vec = (...pairs) => { const a = new Array(D).fill(0); for (const [i, x] of pairs) a[i] = x; return a; };
const lit = (a) => `[${a.join(",")}]`; // PostgREST nhận vector dạng chuỗi
const S = Math.SQRT1_2;
const MODEL = `test-model-${tag}`, MODEL2 = `test-model2-${tag}`;

const ids = { users: [], artists: [], tracks: [], playlists: [] };
const users = [];
const mk = async (label) => {
  const u = (await svc.auth.admin.createUser({ email: `srch-${label}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
  ids.users.push(u.id);
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email: u.email, password: pw });
  if (error) throw error;
  return { id: u.id, c };
};
const ins = async (table, row) => { const { data, error } = await svc.from(table).insert(row).select("id").single(); if (error) throw new Error(`insert ${table}: ${error.message}`); return data.id; };
const search = async (c, q, p = {}) => { const { data, error } = await c.rpc("search_catalog", { p_q: q, ...p }); if (error) throw new Error(`search_catalog(${q}): ${error.message}`); return data; };
const row = (rows, kind, id) => rows.find((r) => r.kind === kind && r.id === id);

try {
  // ── migration đã chạy chưa
  const p11 = await svc.rpc("fold_text", { p_text: "x" });
  if (p11.error) { console.log("Chưa chạy migration 0011_search_base.sql:", p11.error.message); process.exit(2); }
  const p12 = await svc.from("track_embeddings").select("track_id").limit(1);
  if (p12.error) { console.log("Chưa chạy migration 0012_ai_tracks.sql:", p12.error.message); process.exit(2); }

  // ── SQL fold_text khớp bảng ca kiểm của TS fold()
  for (const [input, want] of FOLD_CASES) {
    const { data, error } = await svc.rpc("fold_text", { p_text: input });
    check(`fold_text(${J(input)}) = ${J(want)} (SQL khớp TS fold)`, !error && data === want, error?.message ?? J(data));
  }

  // ── dữ liệu tạm
  const [A, B] = [await mk("a"), await mk("b")]; users.push(A, B);
  const anonClient = createClient(url, anon, { auth: { persistSession: false } });
  const art1 = await ins("artists", { name: `Sơn Tùng ${tag}` }); ids.artists.push(art1);
  const art2 = await ins("artists", { name: `Đặng Thái ${tag}` }); ids.artists.push(art2);
  const lyricT1 = `[ti:Bài thử]\n[00:01.00]Mưa rơi trên phố vắng\n[00:05.00]Cầu vồng sau mưa ${tag}\n[00:09.00]<00:09.00>Xin đừng bỏ\n[00:12.00]tôi lại một mình ${tag}\n`;
  const track = async (o) => { const id = await ins("tracks", { audio_key: `x/${tag}.mp3`, ...o }); ids.tracks.push(id); return id; };
  const T1 = await track({ title: `Lạ Lùng ${tag}`, artist_id: art1, source: "manual", is_public: true, lyrics: lyricT1, lyrics_source: "manual" });
  const T2 = await track({ title: `Đông Kiếm Em ${tag}`, artist_id: art2, source: "manual", is_public: true });
  const T3 = await track({ title: `Suno Private ${tag}`, owner_id: A.id, source: "suno", is_public: false, lyrics: `Bí mật riêng tư ${tag}`, lyrics_source: "suno" });
  const T4 = await track({ title: `Vector Far ${tag}`, artist_id: art1, source: "manual", is_public: true });
  const T5 = await track({ title: `Other Model ${tag}`, artist_id: art1, source: "manual", is_public: true });
  const PL = await ins("playlists", { owner_id: A.id, name: `Mưa Playlist ${tag}` }); ids.playlists.push(PL);

  // ── khớp tên: trùng / bắt đầu bằng / chứa / gần đúng, bỏ dấu hai chiều
  let r = await search(B.c, `son tung ${tag}`);
  check("`son tung <tag>` ra nghệ sĩ `Sơn Tùng <tag>` (rank 0 = trùng hẳn)", row(r, "artist", art1)?.rank === 0, J(r));
  r = await search(B.c, `Sơn Tùng ${tag}`);
  check("gõ có dấu cũng ra (rank 0)", row(r, "artist", art1)?.rank === 0);
  r = await search(B.c, `dang thai`);
  check("`dang thai` ra `Đặng Thái <tag>` (đ↔d, rank 1 = bắt đầu bằng)", row(r, "artist", art2)?.rank === 1, J(r.filter((x) => x.kind === "artist")));
  r = await search(B.c, `tung ${tag}`);
  check("`tung <tag>` → rank 2 (chứa)", row(r, "artist", art1)?.rank === 2);
  r = await search(B.c, `son tumg ${tag}`);
  check("lỗi chính tả 1 ký tự (`tumg`) → vẫn ra, rank 3 (gần đúng)", row(r, "artist", art1)?.rank === 3, J(r.filter((x) => x.kind === "artist")));
  check("rank gần đúng có score > 0", (row(r, "artist", art1)?.score ?? 0) > 0);
  r = await search(B.c, `la lung ${tag}`);
  check("bài: `la lung <tag>` ra `Lạ Lùng <tag>` rank 0, không kèm snippet", row(r, "song", T1)?.rank === 0 && row(r, "song", T1)?.snippet === null, J(row(r, "song", T1)));
  r = await search(B.c, `Mưa Playlist ${tag}`);
  check("playlist riêng tư của A: người khác KHÔNG thấy (RLS)", !row(r, "playlist", PL));
  r = await search(A.c, `mua playlist ${tag}`);
  check("playlist riêng tư: chủ thấy (bỏ dấu)", row(r, "playlist", PL)?.rank === 0);

  // ── truy vấn ngắn / ký tự đặc biệt không nổ
  for (const q of ["a", "đ", "ab", "", "   ", "%", "_", "\\", "x".repeat(300)]) {
    const { data, error } = await A.c.rpc("search_catalog", { p_q: q });
    check(`query ${J(q.length > 20 ? q.slice(0, 5) + "…(" + q.length + ")" : q)} không lỗi`, !error && Array.isArray(data), error?.message);
    if (q.length && q.length < 3 && q.trim()) check(`query ngắn ${J(q)}: chỉ rank 0–2 (không trigram / lyric)`, data.every((x) => x.rank <= 2), J(data.map((x) => x.rank)));
  }
  for (const q of ["%", "_"]) {
    const { data } = await A.c.rpc("search_catalog", { p_q: q });
    check(`\`${q}\` không phải ký tự đại diện (không khớp bài của test)`, ![T1, T2, T3, T4, T5].some((id) => row(data, "song", id)));
  }

  // ── lyric: snippet, bỏ dấu, cụm vắt qua 2 dòng, RLS
  // (câu tìm KHÔNG chứa ${tag}: tên bài test cũng chứa đúng số đó nên sẽ khớp gần đúng theo TÊN (rank 3) trước; tra kết quả theo id bài nên không lẫn bài thật)
  r = await search(B.c, `cau vong sau mua`);
  const l1 = row(r, "song", T1);
  check("khớp lyric: bài ra với rank 4 + snippet đúng dòng lời (đã bỏ mốc thời gian)", l1?.rank === 4 && l1.snippet === `Cầu vồng sau mưa ${tag}`, J(l1));
  r = await search(B.c, `xin dung bo toi lai mot minh`);
  check("cụm vắt qua 2 dòng lyric vẫn khớp; snippet = dòng chứa từ đầu", row(r, "song", T1)?.rank === 4 && row(r, "song", T1)?.snippet === "Xin đừng bỏ", J(row(r, "song", T1)));
  r = await search(B.c, `bi mat rieng tu`);
  check("lyric của bài Suno private: người khác KHÔNG thấy (RLS)", !row(r, "song", T3));
  r = await search(A.c, `bi mat rieng tu`);
  check("lyric của bài Suno private: chủ thấy", row(r, "song", T3)?.rank === 4 && row(r, "song", T3)?.snippet === `Bí mật riêng tư ${tag}`, J(row(r, "song", T3)));
  r = await search(B.c, `suno private ${tag}`);
  check("tên bài Suno private: người khác KHÔNG thấy", !row(r, "song", T3));

  // ── lyrics_fold (cột sinh) + guard_track_update
  const { data: lf } = await svc.from("tracks").select("lyrics_fold").eq("id", T1).single();
  check("lyrics_fold: bỏ mốc / meta / dấu, gộp dòng", lf.lyrics_fold === `mua roi tren pho vang cau vong sau mua ${tag} xin dung bo toi lai mot minh ${tag}`, J(lf.lyrics_fold));
  await svc.from("tracks").update({ lyrics: `[00:01.00]Trăng sáng đêm nay ${tag}`, lyrics_source: "manual" }).eq("id", T1);
  r = await search(B.c, `trang sang dem nay`);
  check("sửa lyric → lyrics_fold cập nhật, tìm được lời mới", row(r, "song", T1)?.rank === 4);
  r = await search(B.c, `cau vong sau mua`);
  check("lời cũ không còn khớp", !row(r, "song", T1));
  await svc.from("tracks").update({ lyrics: null, lyrics_source: null }).eq("id", T1);
  const { data: lf2 } = await svc.from("tracks").select("lyrics_fold").eq("id", T1).single();
  check("xoá lyric → lyrics_fold = null", lf2.lyrics_fold === null);

  const own = await A.c.from("tracks").update({ is_public: true }).eq("id", T3).select("id");
  check("guard_track_update: chủ bài Suno vẫn đổi được is_public (cột sinh không làm guard báo lỗi)", !own.error && own.data?.length === 1, own.error?.message);
  const bad1 = await A.c.from("tracks").update({ title: "hack" }).eq("id", T3);
  check("guard_track_update: chủ bài Suno vẫn KHÔNG sửa được cột khác (title)", !!bad1.error);
  const bad2 = await A.c.from("tracks").update({ lyrics: "hack", lyrics_source: "manual" }).eq("id", T3);
  check("guard_track_update: chủ bài Suno không sửa được lyric", !!bad2.error);
  const { data: t3 } = await svc.from("tracks").select("title,lyrics").eq("id", T3).single();
  check("bài Suno không bị đổi", t3.title === `Suno Private ${tag}` && t3.lyrics === `Bí mật riêng tư ${tag}`);
  await svc.from("tracks").update({ is_public: false }).eq("id", T3);

  // ── giới hạn số dòng + quyền gọi
  r = await search(B.c, `${tag}`, { p_songs: 1, p_artists: 1, p_playlists: 0 });
  check("p_songs / p_artists / p_playlists giới hạn số dòng mỗi loại", r.filter((x) => x.kind === "song").length <= 1 && r.filter((x) => x.kind === "artist").length <= 1 && r.every((x) => x.kind !== "playlist"), J(r.map((x) => x.kind)));
  r = await search(B.c, `${tag}`, { p_songs: 0, p_artists: 0, p_playlists: 0 });
  check("giới hạn 0 → không có dòng nào", r.length === 0);
  const anonRes = await anonClient.rpc("search_catalog", { p_q: "a" });
  check("khách chưa đăng nhập không gọi được search_catalog", !!anonRes.error);

  // ── suggest_correction (Did you mean)
  let sc = await B.c.rpc("suggest_correction", { p_q: `la lumg ${tag}` });
  check("suggest_correction: `la lumg <tag>` → gợi ý `Lạ Lùng <tag>`", !sc.error && sc.data?.some((x) => x.kind === "song" && x.id === T1 && x.name === `Lạ Lùng ${tag}`), J(sc.error ?? sc.data));
  sc = await B.c.rpc("suggest_correction", { p_q: `la lung ${tag}` });
  check("suggest_correction: tên đã trùng hẳn thì không gợi ý chính nó", !sc.error && !sc.data?.some((x) => x.id === T1));
  sc = await B.c.rpc("suggest_correction", { p_q: "ab" });
  check("suggest_correction: query < 3 ký tự → rỗng, không lỗi", !sc.error && sc.data.length === 0);
  sc = await B.c.rpc("suggest_correction", { p_q: `bi mat suno private ${tag}` });
  check("suggest_correction tôn trọng RLS (không gợi ý bài Suno private của người khác)", !sc.error && !sc.data?.some((x) => x.id === T3));

  // ── hạn mức AI (cho tính năng AI khác; search không dùng)
  const quota = (u, kind, limit) => u.c.rpc("consume_ai_quota", { p_kind: kind, p_limit: limit });
  const seq = [];
  for (let i = 0; i < 4; i++) seq.push((await quota(A, "test_search", 3)).data);
  check("consume_ai_quota: 3 lượt đầu true, lượt 4 false (không vượt hạn mức)", J(seq) === "[true,true,true,false]", J(seq));
  const cnt = async (u, kind) => (await svc.from("ai_usage").select("count,day").eq("user_id", u.id).eq("kind", kind)).data ?? [];
  check("bộ đếm dừng ở hạn mức (3), không tăng khi bị từ chối", J((await cnt(A, "test_search")).map((x) => x.count)) === "[3]");
  check("hạn mức tính riêng từng user", (await quota(B, "test_search", 3)).data === true);
  check("hạn mức tính riêng từng kind", (await quota(A, "test_other", 3)).data === true);
  const par = await Promise.all(Array.from({ length: 10 }, () => quota(B, "test_par", 4)));
  check("gọi song song 10 lần, hạn mức 4 → đúng 4 true (nguyên tử)", par.filter((x) => x.data === true).length === 4 && J((await cnt(B, "test_par")).map((x) => x.count)) === "[4]", J(par.map((x) => x.data)));
  check("limit ≤ 0 → false", (await quota(A, "test_zero", 0)).data === false && (await quota(A, "test_zero", -5)).data === false);
  check("kind sai định dạng → false, không tạo hàng", (await quota(A, "Bad Kind!", 5)).data === false && (await cnt(A, "Bad Kind!")).length === 0);
  check("service role (không có auth.uid) → false", (await svc.rpc("consume_ai_quota", { p_kind: "test_search", p_limit: 5 })).data === false);
  check("khách chưa đăng nhập không gọi được consume_ai_quota", !!(await anonClient.rpc("consume_ai_quota", { p_kind: "test_search", p_limit: 5 })).error);
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  await svc.from("ai_usage").update({ day: yesterday }).eq("user_id", A.id).eq("kind", "test_search");
  check("sang ngày mới → bộ đếm bắt đầu lại (true) và hàng cũ giữ nguyên", (await quota(A, "test_search", 3)).data === true && (await cnt(A, "test_search")).length === 2);
  check("user đọc được bộ đếm của mình, không đọc được của người khác", (await A.c.from("ai_usage").select("user_id")).data.every((x) => x.user_id === A.id) && (await B.c.from("ai_usage").select("user_id").eq("user_id", A.id)).data.length === 0);
  const wr = await A.c.from("ai_usage").update({ count: 0 }).eq("user_id", A.id).select();
  const wi = await A.c.from("ai_usage").insert({ user_id: A.id, day: yesterday, kind: "test_hack", count: 1 });
  check("user KHÔNG tự sửa / thêm bộ đếm (RLS không có policy ghi)", (wr.data?.length ?? 0) === 0 && !!wi.error);

  // ── bảng AI: user chỉ đọc; service role ghi vector GIẢ
  const w1 = await A.c.from("track_ai_tags").insert({ track_id: T3, moods: ["sad"], source: "llm" });
  const w2 = await A.c.from("track_embeddings").insert({ track_id: T3, embedding: lit(vec([0, 1])), model: MODEL });
  const w3 = await A.c.from("lyric_chunks").insert({ track_id: T3, idx: 0, content: "x", embedding: lit(vec([0, 1])), model: MODEL });
  check("user KHÔNG ghi được track_ai_tags / track_embeddings / lyric_chunks", !!w1.error && !!w2.error && !!w3.error);

  const must = async (p) => { const { error } = await p; if (error) throw new Error(error.message); };
  await must(svc.from("track_ai_tags").insert({ track_id: T1, moods: ["sad", "nostalgic"], energy: 0.3, valence: 0.2, genres: ["ballad"], language: "vi", summary: "test", themes: ["rain"], source: "llm", model: "chat" }));
  await must(svc.from("track_ai_tags").insert({ track_id: T3, moods: ["happy"], source: "llm" }));
  const bad4 = await svc.from("track_ai_tags").insert({ track_id: T2, moods: ["sad", "happy", "chill", "party"], source: "llm" });
  const bad5 = await svc.from("track_ai_tags").insert({ track_id: T2, moods: ["banana"], source: "llm" });
  const bad6 = await svc.from("track_ai_tags").insert({ track_id: T2, moods: ["sad"], energy: 1.5, source: "llm" });
  check("track_ai_tags: check chặn > 3 mood, mood ngoài từ vựng, energy ngoài 0..1", !!bad4.error && !!bad5.error && !!bad6.error);
  const tagsA = await A.c.from("track_ai_tags").select("track_id").in("track_id", [T1, T3]);
  const tagsB = await B.c.from("track_ai_tags").select("track_id").in("track_id", [T1, T3]);
  check("đọc tag theo RLS của bài: B chỉ thấy tag bài công khai, A thấy cả bài Suno của mình", J(tagsB.data.map((x) => x.track_id)) === J([T1]) && tagsA.data.length === 2, J([tagsA.data, tagsB.data]));

  await must(svc.from("track_embeddings").insert([
    { track_id: T1, embedding: lit(vec([0, 1])), model: MODEL },
    { track_id: T2, embedding: lit(vec([0, S], [1, S])), model: MODEL },
    { track_id: T3, embedding: lit(vec([0, 1])), model: MODEL },
    { track_id: T4, embedding: lit(vec([2, 1])), model: MODEL },
    { track_id: T5, embedding: lit(vec([0, 1])), model: MODEL2 },
  ]));
  await must(svc.from("lyric_chunks").insert([
    { track_id: T1, idx: 0, content: "chunk a", embedding: lit(vec([0, 1])), model: MODEL },
    { track_id: T1, idx: 1, content: "chunk b", embedding: lit(vec([1, 1])), model: MODEL },
    { track_id: T4, idx: 0, content: "chunk c", embedding: lit(vec([1, S], [2, S])), model: MODEL },
    { track_id: T5, idx: 0, content: "chunk d", embedding: lit(vec([1, 1])), model: MODEL2 },
  ]));
  const near = (x, y) => Math.abs(x - y) < 1e-4;

  // match_tracks: thứ tự, similarity, exclude, limit, model, RLS
  let m = await A.c.rpc("match_tracks", { p_embedding: lit(vec([0, 1])), p_model: MODEL, p_limit: 10 });
  check("match_tracks: đúng thứ tự giống nhất → ít giống (T1, T3 = 1.0 · T2 ≈ 0.707 · T4 = 0), chỉ cùng model", !m.error && J(m.data.map((x) => x.track_id).slice(2)) === J([T2, T4]) && new Set(m.data.slice(0, 2).map((x) => x.track_id)).size === 2 && m.data.length === 4, J(m.error ?? m.data));
  check("match_tracks: similarity tính đúng", near(m.data[0].similarity, 1) && near(m.data[2].similarity, S) && near(m.data[3].similarity, 0));
  check("match_tracks: không lẫn bài khác model (T5)", !m.data.some((x) => x.track_id === T5));
  m = await B.c.rpc("match_tracks", { p_embedding: lit(vec([0, 1])), p_model: MODEL, p_limit: 10 });
  check("match_tracks: RLS — B không thấy bài Suno private (T3)", !m.error && !m.data.some((x) => x.track_id === T3) && m.data.some((x) => x.track_id === T1));
  m = await A.c.rpc("match_tracks", { p_embedding: lit(vec([0, 1])), p_model: MODEL, p_limit: 10, p_exclude: [T1, T3] });
  check("match_tracks: p_exclude loại đúng các id", !m.error && J(m.data.map((x) => x.track_id)) === J([T2, T4]), J(m.data));
  m = await A.c.rpc("match_tracks", { p_embedding: lit(vec([0, 1])), p_model: MODEL, p_limit: 2 });
  check("match_tracks: p_limit", !m.error && m.data.length === 2);
  m = await A.c.rpc("match_tracks", { p_embedding: lit(vec([0, 1])), p_model: MODEL2, p_limit: 10 });
  check("match_tracks: model khác → chỉ hàng của model đó", !m.error && J(m.data.map((x) => x.track_id)) === J([T5]));
  m = await A.c.rpc("match_tracks", { p_embedding: lit(vec([0, 1])), p_model: `none-${tag}`, p_limit: 10 });
  check("match_tracks: model không tồn tại → rỗng", !m.error && m.data.length === 0);
  m = await A.c.rpc("match_tracks", { p_embedding: "[1,2,3]", p_model: MODEL });
  check("match_tracks: sai số chiều vector → lỗi (không trả kết quả bậy)", !!m.error);
  check("khách chưa đăng nhập không gọi được match_tracks", !!(await anonClient.rpc("match_tracks", { p_embedding: lit(vec([0, 1])), p_model: MODEL })).error);

  // similar_tracks
  let st = await A.c.rpc("similar_tracks", { p_track: T1, p_limit: 10 });
  const stIds = st.data?.map((x) => x.track_id) ?? [];
  check("similar_tracks: không gồm chính bài gốc, không lẫn model khác; T3 (đồng vector, A thấy) xếp trước T2, T4 cuối", !st.error && !stIds.includes(T1) && !stIds.includes(T5) && J(stIds) === J([T3, T2, T4]), J(st.error ?? st.data));
  st = await A.c.rpc("similar_tracks", { p_track: T1, p_limit: 10, p_exclude: [T3, T2] });
  check("similar_tracks: p_exclude hoạt động", !st.error && J(st.data.map((x) => x.track_id)) === J([T4]));
  st = await B.c.rpc("similar_tracks", { p_track: T1, p_limit: 10 });
  check("similar_tracks: RLS — B không thấy T3", !st.error && !st.data.some((x) => x.track_id === T3));
  st = await A.c.rpc("similar_tracks", { p_track: T1, p_limit: 1 });
  check("similar_tracks: p_limit", !st.error && st.data.length === 1);
  st = await A.c.rpc("similar_tracks", { p_track: crypto.randomUUID(), p_limit: 5 });
  check("similar_tracks: bài không có vector (id lạ) → rỗng, không lỗi", !st.error && st.data.length === 0);
  st = await A.c.rpc("similar_tracks", { p_track: T4, p_limit: 5 });
  check("similar_tracks: bài có vector khác model không bị kéo vào", !st.error && !st.data.some((x) => x.track_id === T5));

  // match_lyric_chunks
  let mc = await A.c.rpc("match_lyric_chunks", { p_embedding: lit(vec([1, 1])), p_model: MODEL, p_limit: 10 });
  check("match_lyric_chunks: thứ tự (chunk b = 1.0 · chunk c ≈ 0.707 · chunk a = 0), kèm nội dung + idx, chỉ cùng model", !mc.error && J(mc.data.map((x) => x.content)) === J(["chunk b", "chunk c", "chunk a"]) && mc.data[0].idx === 1 && mc.data[0].track_id === T1 && near(mc.data[0].similarity, 1) && near(mc.data[1].similarity, S) && near(mc.data[2].similarity, 0), J(mc.error ?? mc.data));
  mc = await A.c.rpc("match_lyric_chunks", { p_embedding: lit(vec([1, 1])), p_model: MODEL, p_limit: 1 });
  check("match_lyric_chunks: p_limit", !mc.error && mc.data.length === 1);
  mc = await A.c.rpc("match_lyric_chunks", { p_embedding: lit(vec([1, 1])), p_model: MODEL2, p_limit: 10 });
  check("match_lyric_chunks: model khác → chỉ hàng của model đó", !mc.error && J(mc.data.map((x) => x.content)) === J(["chunk d"]));

  // cascade: xoá bài → dữ liệu AI đi theo
  const delT5 = await svc.from("tracks").delete().eq("id", T5);
  const left = await svc.from("track_embeddings").select("track_id").eq("track_id", T5);
  const leftC = await svc.from("lyric_chunks").select("track_id").eq("track_id", T5);
  check("xoá bài → track_embeddings + lyric_chunks của bài bị xoá theo (cascade)", !delT5.error && left.data.length === 0 && leftC.data.length === 0, delT5.error?.message);
} catch (e) {
  fails++;
  console.log("ERROR", e?.stack ?? e);
} finally {
  // dọn: dữ liệu AI → playlist → bài → nghệ sĩ → user (con trước cha); lỗi xoá KHÔNG bị nuốt
  const del = async (label, p) => { const { error } = await p; if (error) { fails++; console.log(`FAIL  dọn ${label}: ${error.message}`); } };
  if (ids.tracks.length) {
    await del("lyric_chunks", svc.from("lyric_chunks").delete().in("track_id", ids.tracks));
    await del("track_embeddings", svc.from("track_embeddings").delete().in("track_id", ids.tracks));
    await del("track_ai_tags", svc.from("track_ai_tags").delete().in("track_id", ids.tracks));
  }
  if (ids.users.length) await del("ai_usage", svc.from("ai_usage").delete().in("user_id", ids.users));
  if (ids.playlists.length) await del("playlists", svc.from("playlists").delete().in("id", ids.playlists));
  if (ids.tracks.length) await del("tracks", svc.from("tracks").delete().in("id", ids.tracks));
  if (ids.artists.length) await del("artists", svc.from("artists").delete().in("id", ids.artists));
  for (const id of ids.users) { const { error } = await svc.auth.admin.deleteUser(id); if (error) { fails++; console.log(`FAIL  dọn user ${id}: ${error.message}`); } }
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
