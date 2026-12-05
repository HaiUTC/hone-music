// Dựng văn bản embedding / chuẩn hoá truy vấn / content_hash. Chạy: node scripts/test-embed-text.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { buildProfileText, normalizeQuery, queryCacheKey, contentHash, lyricsForTagging, cutChars } = await import("../src/use-cases/embed-text.ts");
const { QUERY_MAX_CHARS, EMBED_TEXT_MAX_CHARS, PROFILE_LYRICS_MAX_CHARS, TAG_LYRICS_MAX_CHARS } = await import("../src/use-cases/ai-constants.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

check("normalizeQuery: gộp khoảng trắng + trim", normalizeQuery("  bài   buồn \n về\tmưa ") === "bài buồn về mưa");
check("normalizeQuery: cắt ≤ 200 ký tự", normalizeQuery("a".repeat(500)).length === QUERY_MAX_CHARS);
check("normalizeQuery: không cắt đôi emoji (cặp surrogate)", (() => { const s = normalizeQuery("😀".repeat(300)); return Array.from(s).length === QUERY_MAX_CHARS && !/[\uD800-\uDBFF]$/.test(s); })());
check("normalizeQuery: rỗng → rỗng", normalizeQuery("   ") === "");
check("cutChars: ngắn hơn giữ nguyên", cutChars("abc", 5) === "abc");
check("queryCacheKey: không phân biệt hoa thường / khoảng trắng", queryCacheKey("m", "Bài  Buồn") === queryCacheKey("m", " bài buồn "));
check("queryCacheKey: giữ dấu (embedding khác nhau theo dấu)", queryCacheKey("m", "mua") !== queryCacheKey("m", "mưa"));
check("queryCacheKey: khác model → khác khoá", queryCacheKey("m1", "x") !== queryCacheKey("m2", "x"));

const prof = buildProfileText({ title: "Lạ Lùng", artist: "Vũ.", summary: "Bài buồn về chia tay", moods: ["sad", "nostalgic"], themes: ["rain", "memory"], lyrics: "[00:01.00]Mưa rơi\n[00:05.00]Em đi rồi" });
check("hồ sơ bài: tên — nghệ sĩ ở dòng đầu", prof.split("\n")[0] === "Lạ Lùng — Vũ.");
check("hồ sơ bài: có summary / Moods / Themes / lời (đã bỏ mốc thời gian)", prof.includes("Bài buồn về chia tay") && prof.includes("Moods: sad, nostalgic") && prof.includes("Themes: rain, memory") && prof.includes("Mưa rơi\nEm đi rồi") && !prof.includes("[00:"), prof);
check("hồ sơ bài: thiếu phần nào thì bỏ phần đó", buildProfileText({ title: "A", artist: "B" }) === "A — B");
check("hồ sơ bài: lời cắt ≤ 1500 ký tự, tổng ≤ giới hạn", (() => { const p = buildProfileText({ title: "A", artist: "B", lyrics: "x".repeat(20000) }); return p.length <= EMBED_TEXT_MAX_CHARS && p.length <= "A — B\n".length + PROFILE_LYRICS_MAX_CHARS; })());
check("lyricsForTagging: bỏ mốc, cắt ≤ 3000", (() => { const t = lyricsForTagging("[00:01.00]hi\n[00:02.00]" + "y".repeat(9000)); return t.startsWith("hi\n") && t.length <= TAG_LYRICS_MAX_CHARS; })());
check("lyricsForTagging: null → rỗng", lyricsForTagging(null) === "");

const h = contentHash("T", "A", "lời");
check("contentHash: ổn định + 64 hex", h === contentHash("T", "A", "lời") && /^[0-9a-f]{64}$/.test(h));
check("contentHash: đổi tên / nghệ sĩ / lyric → đổi", new Set([h, contentHash("T2", "A", "lời"), contentHash("T", "A2", "lời"), contentHash("T", "A", "lời2")]).size === 4);
check("contentHash: không nhầm ranh giới trường (T|A vs TA|)", contentHash("TA", "", null) !== contentHash("T", "A", null));
check("contentHash: null lyric = chuỗi rỗng", contentHash("T", "A", null) === contentHash("T", "A", ""));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
