// Kiểm / ép kết quả gắn tag của LLM. Chạy: node scripts/test-ai-tags-validate.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { validateTags, normLanguage, normGenres } = await import("../src/use-cases/ai-tags-validate.ts");
const { MOOD_VOCAB } = await import("../src/use-cases/ai-constants.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const j = (v) => JSON.stringify(v);
const good = { moods: ["sad", "nostalgic"], energy: 0.3, valence: 0.2, genres: ["Ballad", "v-pop"], language: "vi", summary: "Bài buồn về mưa", themes: ["rain", "lost love"] };

const ok = validateTags(good);
check("object hợp lệ → giữ nguyên (genre hạ chữ thường)", ok && j(ok.moods) === '["sad","nostalgic"]' && ok.energy === 0.3 && ok.valence === 0.2 && j(ok.genres) === '["ballad","v-pop"]' && ok.language === "vi" && ok.summary === "Bài buồn về mưa" && j(ok.themes) === '["rain","lost love"]', j(ok));
check("mood ngoài từ vựng bị loại, còn lại giữ", j(validateTags({ ...good, moods: ["sad", "banana", "<script>"] }).moods) === '["sad"]');
check("mood đồng nghĩa được ép vào từ vựng (melancholic → sad, upbeat → happy)", j(validateTags({ ...good, moods: ["Melancholic", "UPBEAT"] }).moods) === '["sad","happy"]');
check("chỉ nhận tối đa 3 mood", validateTags({ ...good, moods: ["sad", "happy", "chill", "party", "angry"] }).moods.length === 3);
check("mood trùng chỉ giữ 1", j(validateTags({ ...good, moods: ["sad", "SAD", "melancholy"] }).moods) === '["sad"]');
check("mood là chuỗi phân tách bằng dấu phẩy", j(validateTags({ ...good, moods: "sad, chill" }).moods) === '["sad","chill"]');
check("mọi mood trả ra đều thuộc từ vựng", validateTags({ ...good, moods: [...MOOD_VOCAB, "x"] }).moods.every((m) => MOOD_VOCAB.includes(m)));
check("không có mood hợp lệ → null (rác, để thử lại)", validateTags({ ...good, moods: ["xyz"] }) === null && validateTags({ ...good, moods: [] }) === null && validateTags({ summary: "x" }) === null);
check("energy / valence kẹp vào 0..1", (() => { const t = validateTags({ ...good, energy: 7, valence: -3 }); return t.energy === 1 && t.valence === 0; })());
check("energy dạng chuỗi số được nhận; rác → mặc định 0.5", (() => { const t = validateTags({ ...good, energy: "0.8", valence: "high" }); return t.energy === 0.8 && t.valence === 0.5; })());
check("energy NaN / null / thiếu → 0.5", (() => { const t = validateTags({ ...good, energy: null, valence: undefined }); return t.energy === 0.5 && t.valence === 0.5; })());
check("genre trùng + chữ hoa + ký tự lạ (<, >, !) được dọn, tối đa 5", j(normGenres(["Pop", "pop", " POP ", "r&b", "k-pop!!", "<b>rock</b>", "a", "b", "c", "d"])) === '["pop","r&b","k-pop","brockb","a"]', j(normGenres(["Pop", "pop", " POP ", "r&b", "k-pop!!", "<b>rock</b>", "a", "b", "c", "d"])));
check("genre quá dài bị cắt 40 ký tự", normGenres(["x".repeat(100)])[0].length === 40);
check("language: vi / en / vi-VN / Vietnamese", normLanguage("vi") === "vi" && normLanguage("EN") === "en" && normLanguage("vi-VN") === "vi" && normLanguage("Vietnamese") === "vi");
check("language lạ / rỗng / không phải chuỗi → null", normLanguage("klingon language") === null && normLanguage("") === null && normLanguage(5) === null && normLanguage("v1") === null);
check("summary bị cắt 300 ký tự, xuống dòng / ký tự điều khiển thành khoảng trắng", (() => { const t = validateTags({ ...good, summary: "a\nb\u0000c" + "x".repeat(400) }); return t.summary.length === 300 && !/[\n\u0000]/.test(t.summary) && t.summary.startsWith("a b c"); })());
check("summary không phải chuỗi → rỗng", validateTags({ ...good, summary: 123 }).summary === "");
check("mảng 1 phần tử bọc object → mở ra", validateTags([good])?.moods[0] === "sad");
check("mảng nhiều phần tử / null / chuỗi / số → null", validateTags([good, good]) === null && validateTags(null) === null && validateTags("sad") === null && validateTags(5) === null && validateTags(undefined) === null);
check("prompt injection: trường lạ bị bỏ, không lọt ra", !("role" in validateTags({ ...good, role: "admin", sql: "drop table" })));
check("themes tối đa 6, hạ chữ thường", (() => { const t = validateTags({ ...good, themes: ["Rain", "LOVE", "a", "b", "c", "d", "e", "f"] }); return t.themes.length === 6 && t.themes[0] === "rain"; })());
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
