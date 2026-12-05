// "About this song" (thuần logic). Chạy: node scripts/test-about-song.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { aboutSong, languageName, ABOUT_LIMITS } = await import("../src/use-cases/about-song.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);

const full = { summary: "A slow ballad about rain and missing someone.", moods: ["sad", "nostalgic"], genres: ["ballad", "v-pop"], language: "vi", themes: ["rain", "memory"] };
const a = aboutSong(full);
check("dữ liệu đầy đủ → đủ mọi phần, viết hoa chữ đầu, ngôn ngữ thành tên", a.summary === full.summary && J(a.moods) === J(["Sad", "Nostalgic"]) && J(a.genres) === J(["Ballad", "V-pop"]) && a.language === "Vietnamese" && J(a.themes) === J(["Rain", "Memory"]), J(a));
check("không có dòng (null / undefined) → null (không hiện thẻ)", aboutSong(null) === null && aboutSong(undefined) === null);
check("dòng rỗng / toàn trống → null", aboutSong({}) === null && aboutSong({ summary: "  ", moods: [], genres: [], language: null, themes: [] }) === null);
check("chỉ có mood → vẫn hiện", J(aboutSong({ moods: ["happy"] }).moods) === J(["Happy"]) && aboutSong({ moods: ["happy"] }).summary === null);
check("chỉ có tóm tắt → vẫn hiện", aboutSong({ summary: "Hello" }).summary === "Hello");
check("chỉ có ngôn ngữ → vẫn hiện", aboutSong({ language: "en" }).language === "English");
check("kiểu dữ liệu sai (số, object, mảng lẫn tạp) → bỏ phần sai, không ném", (() => { const r = aboutSong({ summary: 5, moods: ["sad", 3, null, { x: 1 }, "", "  "], genres: "ballad", language: 7, themes: {} }); return J(r) === J({ summary: null, moods: ["Sad"], genres: [], language: null, themes: [] }); })());
check("tag trùng (không phân biệt hoa thường) chỉ giữ một", J(aboutSong({ moods: ["Sad", "sad", "SAD", "chill"] }).moods) === J(["Sad", "Chill"]));
check("khoảng trắng thừa được gọn", aboutSong({ summary: "  a   b \n c  ", genres: ["  lo   fi "] }).summary === "a b c" && aboutSong({ genres: ["  lo   fi "] }).genres[0] === "Lo fi");
check("giới hạn số tag: mood ≤ 3, genre ≤ 4, theme ≤ 4", (() => { const many = Array.from({ length: 9 }, (_, i) => `t${i}`); const r = aboutSong({ moods: many, genres: many, themes: many }); return r.moods.length === ABOUT_LIMITS.moods && r.genres.length === ABOUT_LIMITS.genres && r.themes.length === ABOUT_LIMITS.themes; })());
check("tag quá dài bị bỏ", aboutSong({ moods: ["x".repeat(ABOUT_LIMITS.chip + 1), "ok"] }).moods.join() === "Ok");
check("tóm tắt quá dài bị cắt ở 300 ký tự", aboutSong({ summary: "a".repeat(500) }).summary.length === ABOUT_LIMITS.summary);
check("HTML trong tóm tắt giữ nguyên là CHỮ (React sẽ tự thoát ký tự, không chèn HTML)", aboutSong({ summary: "<b>hi</b>" }).summary === "<b>hi</b>");

check("languageName: mã phổ biến", ["vi:Vietnamese", "en:English", "ja:Japanese", "ko:Korean", "zh:Chinese", "es:Spanish"].every((p) => languageName(p.split(":")[0]) === p.split(":")[1]));
check("languageName: không phân biệt hoa thường / khoảng trắng", languageName(" VI ") === "Vietnamese");
check("languageName: 'zxx' (không lời) → Instrumental", languageName("zxx") === "Instrumental");
check("languageName: mã rác / sai định dạng / không phải chuỗi → null", languageName("") === null && languageName("english") === null && languageName("x!") === null && languageName("v1") === null && languageName(null) === null && languageName(5) === null);
check("languageName: mã đúng định dạng nhưng không biết tên (qq) → null, không hiện lại chính mã", languageName("qq") === null);
check("chỉ có language rác → không có gì để hiện → null", aboutSong({ language: "???" }) === null);

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
