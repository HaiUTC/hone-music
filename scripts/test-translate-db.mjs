// Dịch lyrics trên Supabase THẬT: ràng buộc bảng `lyrics_translations`, RLS (đọc / ghi), translateLyrics với client thật + AI GIẢ (không gọi OpenAI), cascade khi xoá bài.
// Cần migration 0014_lyrics_translations.sql. Chạy: node --env-file=.env.local scripts/test-translate-db.mjs
// Dữ liệu tạm có ${tag} (Date.now()) + user @example.com. Dọn trong finally: bài (bản dịch xoá theo bài) → nghệ sĩ → user.
// Chạy xong: node --env-file=.env.local scripts/clean-test-data.mjs --fail-if-found
import "./lib/ts-alias.mjs";
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now(), pw = "Test-translate-9!x";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);

const { translateLyrics } = await import("../src/use-cases/translate-lyrics.ts");
const { sourceHash } = await import("../src/use-cases/translate-hash.ts");

const ids = { users: [], artists: [], tracks: [] };
const must = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };
const mkUser = async (label) => {
  const u = (await svc.auth.admin.createUser({ email: `tr-${label}-${tag}@example.com`, password: pw, email_confirm: true })).data.user;
  ids.users.push(u.id);
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email: u.email, password: pw });
  if (error) throw error;
  return { id: u.id, c };
};
const LYRICS = `[00:01.00]Xin chào ${tag}\n[00:03.00]\n[00:05.00]Tạm biệt`;
const calls = [];
const ai = async (texts, language) => { calls.push({ texts, language }); return texts.map((t) => `EN:${t}`); };
const rows = async (trackId) => must(svc.from("lyrics_translations").select("*").eq("track_id", trackId));

try {
  const probe = await svc.from("lyrics_translations").select("track_id").limit(1); // KHÔNG dùng head:true: HEAD không báo lỗi khi thiếu bảng
  if (probe.error) { console.log("Chưa chạy migration 0014_lyrics_translations.sql:", probe.error.message); process.exit(2); }

  const [A, B] = [await mkUser("a"), await mkUser("b")];
  const artist = (await must(svc.from("artists").insert({ name: `Tr Artist ${tag}` }).select("id").single())).id; ids.artists.push(artist);
  const pub = (await must(svc.from("tracks").insert({ title: `Tr-pub ${tag}`, artist_id: artist, audio_key: `x/${tag}.mp3`, source: "manual", is_public: true, lyrics: LYRICS, lyrics_source: "manual" }).select("id").single())).id; ids.tracks.push(pub);
  const priv = (await must(svc.from("tracks").insert({ title: `Tr-private ${tag}`, owner_id: A.id, audio_key: `x/${tag}.mp3`, source: "suno", is_public: false, lyrics: `[00:01.00]Bí mật ${tag}`, lyrics_source: "suno" }).select("id").single())).id; ids.tracks.push(priv);

  // ═══ A. Ràng buộc của bảng (service role: chỉ còn check / PK / FK)
  const ins = async (row) => (await svc.from("lyrics_translations").insert({ source_hash: "h", ...row })).error;
  check("check: lang ngoài 6 mã bị chặn", !!(await ins({ track_id: pub, lang: "fr", lines: [] })) && !!(await ins({ track_id: pub, lang: "EN", lines: [] })));
  check("check: lines không phải mảng JSON bị chặn", !!(await ins({ track_id: pub, lang: "en", lines: { a: 1 } })) && !!(await ins({ track_id: pub, lang: "en", lines: "x" })));
  check("check: lines quá 300 phần tử bị chặn", !!(await ins({ track_id: pub, lang: "en", lines: Array(301).fill("a") })));
  check("FK: track_id không tồn tại bị chặn", !!(await ins({ track_id: "00000000-0000-4000-8000-000000000000", lang: "en", lines: [] })));
  check("thiếu source_hash bị chặn", !!(await svc.from("lyrics_translations").insert({ track_id: pub, lang: "en", lines: [] })).error);
  check("không có dòng nào được tạo từ các lần thử hỏng", (await rows(pub)).length === 0);
  check("đúng 300 dòng được chấp nhận", !(await ins({ track_id: pub, lang: "ja", lines: Array(300).fill("a") })));
  check("PK: (track, lang) trùng bị chặn", !!(await ins({ track_id: pub, lang: "ja", lines: [] })));
  await must(svc.from("lyrics_translations").delete().eq("track_id", pub));

  // ═══ B. RLS
  await must(svc.from("lyrics_translations").insert([
    { track_id: pub, lang: "vi", lines: ["x"], source_hash: "h" }, { track_id: priv, lang: "vi", lines: ["SECRET"], source_hash: "h" },
  ]));
  const readB = await B.c.from("lyrics_translations").select("track_id,lines");
  check("user đọc được bản dịch của bài công khai", !readB.error && readB.data.some((r) => r.track_id === pub), J(readB));
  check("user B KHÔNG đọc được bản dịch của bài Suno private của A", !readB.data.some((r) => r.track_id === priv) && !J(readB.data).includes("SECRET"));
  const readA = await A.c.from("lyrics_translations").select("track_id").eq("track_id", priv);
  check("chủ bài (A) đọc được bản dịch bài private của mình", readA.data?.length === 1, J(readA));
  const anonRead = await createClient(url, anon, { auth: { persistSession: false } }).from("lyrics_translations").select("track_id").limit(1);
  check("anon không đọc được (lỗi quyền hoặc rỗng)", !!anonRead.error || (anonRead.data ?? []).length === 0, J(anonRead));
  const wIns = await A.c.from("lyrics_translations").insert({ track_id: pub, lang: "en", lines: ["hack"], source_hash: "h" });
  check("user KHÔNG ghi (insert) được", !!wIns.error);
  const wUpd = await A.c.from("lyrics_translations").update({ lines: ["hack"] }).eq("track_id", priv).select();
  check("user KHÔNG sửa (update) được, kể cả bản của bài mình", !!wUpd.error || (wUpd.data ?? []).length === 0);
  const wDel = await A.c.from("lyrics_translations").delete().eq("track_id", priv).select();
  check("user KHÔNG xoá (delete) được", !!wDel.error || (wDel.data ?? []).length === 0);
  check("dữ liệu sau các lần thử ghi của user vẫn nguyên", J((await rows(priv))[0].lines) === J(["SECRET"]));
  await must(svc.from("lyrics_translations").delete().in("track_id", [pub, priv]));

  // ═══ C. translateLyrics với client thật + AI giả
  const run = (user, trackId, lang = "en") => translateLyrics(user.c, svc, { trackId, lang }, { ai, model: "fake-model" });
  const r1 = await run(B, pub);
  check("lần đầu: dịch, cached=false, dòng trống giữ \"\"", !r1.error && r1.cached === false && J(r1.lines) === J([`EN:Xin chào ${tag}`, "", "EN:Tạm biệt"]), J(r1));
  const saved = await rows(pub);
  check("đã lưu 1 dòng đúng: lang, lines, model, source_hash", saved.length === 1 && saved[0].lang === "en" && J(saved[0].lines) === J(r1.lines) && saved[0].model === "fake-model" && saved[0].source_hash === sourceHash(LYRICS), J(saved));
  const n1 = calls.length;
  const r2 = await run(A, pub);
  check("người khác dịch cùng bài + ngôn ngữ: dùng cache chung, KHÔNG gọi AI", r2.cached === true && calls.length === n1 && J(r2.lines) === J(r1.lines), J(r2));
  const r3 = await run(B, pub, "vi");
  check("ngôn ngữ khác: gọi AI, lưu thêm", r3.cached === false && calls.length === n1 + 1 && (await rows(pub)).length === 2);
  await must(svc.from("tracks").update({ lyrics: LYRICS.replace("Tạm biệt", "Hẹn gặp lại") }).eq("id", pub));
  const r4 = await run(B, pub);
  check("admin sửa lời → bản dịch cũ hết hạn, dịch lại và GHI ĐÈ (không thêm dòng)", r4.cached === false && r4.lines[2] === "EN:Hẹn gặp lại" && (await rows(pub)).filter((r) => r.lang === "en").length === 1, J(r4));
  const rp = await run(B, priv);
  check("B dịch bài Suno private của A → not_found (RLS giấu), KHÔNG gọi AI, không lưu", rp.code === "not_found" && calls.every((c) => !J(c).includes("Bí mật")) && (await rows(priv)).length === 0, J(rp));
  const ra = await run(A, priv);
  check("A dịch bài private của chính mình → được", !ra.error && ra.lines[0] === "EN:Bí mật " + tag, J(ra));
  const rn = await run(A, "00000000-0000-4000-8000-000000000000");
  check("bài không tồn tại → not_found", rn.code === "not_found");

  // ═══ D. Cascade
  await must(svc.from("tracks").delete().eq("id", priv)); ids.tracks = ids.tracks.filter((t) => t !== priv);
  check("xoá bài → bản dịch của bài đó xoá theo (cascade)", (await rows(priv)).length === 0);
} catch (e) {
  fails++;
  console.log("FAIL  lỗi không mong đợi:", e instanceof Error ? e.message : e);
} finally {
  // bài (bản dịch xoá theo) → nghệ sĩ → user. Lỗi xoá KHÔNG được nuốt.
  const errs = [];
  const del = async (p) => { const { error } = await p; if (error) errs.push(error.message); };
  if (ids.tracks.length) await del(svc.from("tracks").delete().in("id", ids.tracks));
  if (ids.artists.length) await del(svc.from("artists").delete().in("id", ids.artists));
  for (const u of ids.users) { const { error } = await svc.auth.admin.deleteUser(u); if (error) errs.push(error.message); }
  if (errs.length) { fails++; console.log("FAIL  dọn dữ liệu tạm lỗi:", errs.join("; ")); }
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
