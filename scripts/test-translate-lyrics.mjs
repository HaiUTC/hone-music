// translateLyrics (cache chung, chia nhóm, kiểm kết quả AI, hết hạn khi lời đổi) với Supabase GIẢ + AI GIẢ. Chạy: node scripts/test-translate-lyrics.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb } from "./lib/fake-sb.mjs";
const { translateLyrics } = await import("../src/use-cases/translate-lyrics.ts");
const { sourceHash } = await import("../src/use-cases/translate-hash.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const T = "123e4567-e89b-42d3-a456-426614174000";
const SYNCED = "[00:01.00]Xin chào\n[00:03.00]\n[00:05.00]Tạm biệt\n[00:07.00]♪";
const quiet = console.error;

/** AI giả: dịch "x" → "EN:x", đếm số lần gọi + ghi lại các nhóm nhận được. `bad` cho phép trả rác ở lần gọi thứ n. */
const mkAi = (bad = () => null) => { const calls = []; const ai = async (texts, language) => { calls.push({ texts, language }); const b = bad(calls.length, texts); if (b !== null) { if (b === "throw") throw new Error("boom"); return b; } return texts.map((t) => `EN:${t}`); }; return { ai, calls }; };
const world = (lyrics = SYNCED, extra = {}) => ({ tracks: [{ id: T, lyrics }], lyrics_translations: [], ...extra });
const run = (db, ai, o = {}, lang = "en") => translateLyrics(fakeSb(db, o.sbOpts), o.svc ?? fakeSb(db, o.svcOpts), { trackId: T, lang }, { ai, model: "chat-1", now: new Date("2026-12-05T12:00:00Z") });

// ── lần đầu: gọi AI, lưu
{
  const db = world(); const { ai, calls } = mkAi();
  const r = await run(db, ai);
  check("lần đầu: dịch đúng, dòng trống giữ \"\", không có mốc thời gian, cached=false", J(r) === J({ lines: ["EN:Xin chào", "", "EN:Tạm biệt", "EN:♪"], cached: false }), J(r));
  check("AI nhận đúng các dòng có chữ (không có dòng trống, không có mốc) + tên ngôn ngữ", calls.length === 1 && J(calls[0].texts) === J(["Xin chào", "Tạm biệt", "♪"]) && calls[0].language === "English", J(calls));
  const row = db.lyrics_translations[0];
  check("đã lưu: track, lang, lines, model, source_hash của lời hiện tại", db.lyrics_translations.length === 1 && row.track_id === T && row.lang === "en" && J(row.lines) === J(r.lines) && row.model === "chat-1" && row.source_hash === sourceHash(SYNCED), J(row));
  const r2 = await run(db, ai);
  check("lần 2 cùng bài + cùng ngôn ngữ: KHÔNG gọi AI (cache), cached=true, cùng kết quả", r2.cached === true && J(r2.lines) === J(r.lines) && calls.length === 1);
  const r3 = await run(db, ai, {}, "vi");
  check("ngôn ngữ khác = bản dịch riêng: gọi AI, lưu thêm một dòng", r3.cached === false && calls.length === 2 && calls[1].language === "Vietnamese" && db.lyrics_translations.length === 2);
}
// ── lời đổi → hết hạn
{
  const db = world(); const { ai, calls } = mkAi();
  await run(db, ai);
  db.tracks[0].lyrics = "[00:01.00]Xin chào\n[00:05.00]Tạm biệt các bạn";
  const r = await run(db, ai);
  check("admin sửa lyric → băm đổi → bản dịch cũ hết hạn, dịch lại, ghi đè (vẫn 1 dòng)", r.cached === false && calls.length === 2 && db.lyrics_translations.length === 1 && db.lyrics_translations[0].source_hash === sourceHash(db.tracks[0].lyrics) && r.lines[1] === "EN:Tạm biệt các bạn", J([r, calls.length]));
}
{
  const db = world(); const { ai, calls } = mkAi();
  await run(db, ai);
  db.tracks[0].lyrics = SYNCED.replace("Tạm biệt", "Hẹn gặp lại"); // sửa lời nhưng SỐ DÒNG GIỮ NGUYÊN: chỉ băm mới phát hiện được
  const r = await run(db, ai);
  check("sửa lời mà số dòng không đổi → vẫn hết hạn nhờ băm, dịch lại với lời mới", r.cached === false && calls.length === 2 && r.lines[2] === "EN:Hẹn gặp lại", J(r));
}
check("cache hỏng (số dòng lệch lời hiện tại) → coi như chưa có, dịch lại", await (async () => { const { ai, calls } = mkAi(); const db = world(SYNCED, { lyrics_translations: [{ track_id: T, lang: "en", lines: ["x"], source_hash: sourceHash(SYNCED) }] }); const r = await run(db, ai); return r.cached === false && calls.length === 1 && r.lines.length === 4; })());
check("cache có phần tử không phải chuỗi → dịch lại", await (async () => { const { ai, calls } = mkAi(); const db = world(SYNCED, { lyrics_translations: [{ track_id: T, lang: "en", lines: ["a", "", 5, "d"], source_hash: sourceHash(SYNCED) }] }); const r = await run(db, ai); return r.cached === false && calls.length === 1; })());

// ── chia nhóm
{
  const lyrics = Array.from({ length: 150 }, (_, i) => `Dòng ${i}`).join("\n"); // chữ thường, 150 dòng
  const db = world(lyrics); const { ai, calls } = mkAi();
  const r = await run(db, ai);
  check("150 dòng → 3 lượt gọi AI (60 + 60 + 30), thứ tự được giữ trong kết quả", calls.length === 3 && J(calls.map((c) => c.texts.length).sort((a, b) => b - a)) === J([60, 60, 30]) && r.lines.length === 150 && r.lines.every((l, i) => l === `EN:Dòng ${i}`), J(calls.map((c) => c.texts.length)));
}

// ── AI trả rác
{
  const db = world(); const { ai, calls } = mkAi((n) => (n === 1 ? ["chỉ một dòng"] : null));
  const r = await run(db, ai);
  check("lần đầu AI trả sai số dòng → hỏi lại 1 lần → đúng thì dùng", r.cached === false && calls.length === 2 && r.lines[0] === "EN:Xin chào");
}
{
  const db = world(); const { ai, calls } = mkAi(() => ["a", "b"]);
  console.error = () => {}; const r = await run(db, ai); console.error = quiet;
  check("AI luôn trả sai → failed, đúng 2 lượt gọi, KHÔNG lưu gì, không bản dịch hỏng", r.code === "failed" && calls.length === 2 && db.lyrics_translations.length === 0, J(r));
}
{
  const db = world(); const { ai } = mkAi(() => "throw");
  console.error = () => {}; const r = await run(db, ai); console.error = quiet;
  check("AI ném lỗi (mạng / timeout) → failed, không ném ra ngoài, không lưu", r.code === "failed" && db.lyrics_translations.length === 0);
}
{
  const db = world(); const { ai } = mkAi((n) => (n === 1 ? [123, null] : null));
  const r = await run(db, ai);
  check("AI trả phần tử không phải chuỗi → bị từ chối, hỏi lại", r.cached === false && r.lines[0] === "EN:Xin chào");
}
{
  const lyrics = Array.from({ length: 70 }, (_, i) => `Dòng ${i}`).join("\n"); const db = world(lyrics);
  const { ai } = mkAi((n, texts) => (texts[0] === "Dòng 60" ? ["chỉ một"] : null));
  console.error = () => {}; const r = await run(db, ai); console.error = quiet;
  check("MỘT nhóm hỏng (cả hai lần) → cả bài báo failed, không lưu bản dịch dở", r.code === "failed" && db.lyrics_translations.length === 0);
}

// ── lỗi đầu vào / quyền
check("bài không tồn tại (hoặc RLS giấu) → not_found, KHÔNG gọi AI", await (async () => { const { ai, calls } = mkAi(); const r = await run({ tracks: [], lyrics_translations: [] }, ai); return r.code === "not_found" && calls.length === 0; })());
check("bài không có lyrics (null / rỗng / chỉ khoảng trắng) → no_lyrics, KHÔNG gọi AI", await (async () => { const out = []; for (const l of [null, "", "  \n  ", "[00:01.00]\n[00:02.00]  "]) { const { ai, calls } = mkAi(); const r = await run(world(l), ai); out.push(r.code === "no_lyrics" && calls.length === 0); } return out.every(Boolean); })());
check("quá 300 dòng → too_long, KHÔNG gọi AI", await (async () => { const { ai, calls } = mkAi(); const r = await run(world(Array.from({ length: 301 }, (_, i) => `d${i}`).join("\n")), ai); return r.code === "too_long" && calls.length === 0; })());
check("đúng 300 dòng → dịch được", await (async () => { const { ai } = mkAi(); const r = await run(world(Array.from({ length: 300 }, (_, i) => `d${i}`).join("\n")), ai); return !r.error && r.lines.length === 300; })());
check("bài bị RLS giấu thì bản dịch đã lưu cũng không lộ (not_found trước khi tra cache)", await (async () => { const { ai } = mkAi(); const db = { tracks: [], lyrics_translations: [{ track_id: T, lang: "en", lines: ["SECRET"], source_hash: "x" }] }; const r = await run(db, ai); return r.code === "not_found" && !J(r).includes("SECRET"); })());

// ── lỗi DB
{
  const { ai, calls } = mkAi(); console.error = () => {};
  const r1 = await run(world(), ai, { sbOpts: { fail: { tracks: "db down" } } });
  const r2 = await run(world(), ai, { sbOpts: { fail: { lyrics_translations: "db down" } } });
  console.error = quiet;
  check("lỗi DB khi đọc bài / cache → failed, không ném, không gọi AI vô ích", r1.code === "failed" && r2.code === "failed" && calls.length === 0);
}
{
  const db = world(); const { ai } = mkAi(); console.error = () => {};
  const r = await run(db, ai, { svcOpts: { fail: { lyrics_translations: { upsert: "no perm" } } } });
  console.error = quiet;
  check("lưu cache lỗi → VẪN trả bản dịch cho người dùng (chỉ log), cached=false", r.cached === false && r.lines.length === 4 && db.lyrics_translations.length === 0);
}
check("ghi cache bằng client SERVICE; client của user chỉ ĐỌC (không upsert)", await (async () => { const db = world(); const { ai } = mkAi(); const userSb = fakeSb(db), svc = fakeSb(db); await translateLyrics(userSb, svc, { trackId: T, lang: "en" }, { ai }); return svc.calls.includes("upsert:lyrics_translations") && !userSb.calls.some((c) => c.startsWith("upsert") || c.startsWith("insert") || c.startsWith("update") || c.startsWith("delete")); })());

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
