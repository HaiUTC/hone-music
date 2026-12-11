// Dịch lyrics (thuần logic): input, chia nhóm, kiểm kết quả AI, ráp lại, băm. Chạy: node scripts/test-translate-input.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { LANGS, langName, isLang, storedLang, TRANSLATE, parseTranslateRequest, lyricsLines, translatable, chunk, validateTranslation, assemble, TRANSLATE_SYSTEM, buildTranslateUser } = await import("../src/use-cases/translate-lyrics-input.ts");
const { sourceHash } = await import("../src/use-cases/translate-hash.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const U = "123e4567-e89b-42d3-a456-426614174000";

check("6 ngôn ngữ: vi, en, ja, ko, zh, es", J(LANGS.map((l) => l.code)) === J(["vi", "en", "ja", "ko", "zh", "es"]) && langName("vi") === "Vietnamese" && langName("zh") === "Chinese");
check("isLang: chỉ nhận mã trong danh sách", isLang("ja") && !isLang("fr") && !isLang("VI") && !isLang("") && !isLang(null) && !isLang(5));

let r = parseTranslateRequest({ trackId: U, lang: "en" });
check("input hợp lệ", r.value?.trackId === U && r.value?.lang === "en", J(r));
check("trackId viết hoa → chuẩn hoá chữ thường", parseTranslateRequest({ trackId: U.toUpperCase(), lang: "vi" }).value?.trackId === U);
check("trackId không phải uuid / thiếu / sai kiểu → lỗi", ["x", "", null, 5, `${U}x`, `'; drop table--`].every((t) => parseTranslateRequest({ trackId: t, lang: "en" }).error === "Invalid track") && parseTranslateRequest({ lang: "en" }).error === "Invalid track");
check("lang lạ / thiếu / sai kiểu → lỗi", ["fr", "", null, 5, "EN", "english"].every((l) => parseTranslateRequest({ trackId: U, lang: l }).error === "Unsupported language") && parseTranslateRequest({ trackId: U }).error === "Unsupported language");
check("body không phải object → lỗi", [null, undefined, "x", 5, [], [U]].every((b) => parseTranslateRequest(b).error === "Invalid request"));

// lyricsLines
check("lyricsLines (có mốc): chỉ phần chữ, đúng thứ tự thời gian, không lẫn mốc", J(lyricsLines("[00:10.00]Hai\n[00:05.00]Một\n[00:12.50]")) === J(["Một", "Hai", ""]));
check("lyricsLines (chữ thường): từng dòng, giữ dòng trống ở giữa", J(lyricsLines("a\n\nb")) === J(["a", "", "b"]));
check("lyricsLines: bỏ thẻ [ti:..] và thẻ từng từ <00:01.00>", J(lyricsLines("[ti:x]\n[00:01.00]<00:01.00>Xin <00:02.00>chào")) === J(["Xin chào"]));
check("lyricsLines: không có mốc thời gian nào lọt vào kết quả", !lyricsLines("[00:01.00]a\n[01:23.45]b").some((l) => /\[\d/.test(l)));
check("lyricsLines: rỗng → []", lyricsLines("").length === 0 && lyricsLines("   \n  ").length === 0);

// translatable / chunk / assemble
const ls = ["Xin chào", "", "  ", "Tạm biệt ", "♪"];
const t = translatable(ls);
check("translatable: bỏ dòng trống / chỉ có khoảng trắng, nhớ vị trí, cắt khoảng trắng đầu cuối", J(t.indices) === J([0, 3, 4]) && J(t.texts) === J(["Xin chào", "Tạm biệt", "♪"]), J(t));
check("chunk: nhóm ≤ 60, giữ thứ tự, không mất phần tử", (() => { const a = Array.from({ length: 150 }, (_, i) => i); const c = chunk(a); return c.length === 3 && c.every((x) => x.length <= TRANSLATE.chunkMax) && c.flat().join() === a.join(); })());
check("chunk: đúng 60 → 1 nhóm; 61 → 2 nhóm; 0 → 0 nhóm", chunk(Array(60).fill(1)).length === 1 && chunk(Array(61).fill(1)).length === 2 && chunk([]).length === 0);
check("chunk: max không hợp lệ (0, âm, NaN) không treo hay lỗi", chunk([1, 2, 3], 0).length === 3 && chunk([1, 2, 3], -5).length === 3 && chunk([1, 2, 3], NaN).length >= 1);
check("assemble: ráp lại đúng chỗ, dòng trống giữ \"\", độ dài = tổng", J(assemble(5, t.indices, ["Hello", "Goodbye", "♪"])) === J(["Hello", "", "", "Goodbye", "♪"]));
check("assemble: thiếu bản dịch → \"\" ; chỉ số ngoài phạm vi bị bỏ", J(assemble(3, [0, 2], ["a"])) === J(["a", "", ""]) && J(assemble(2, [0, 9], ["a", "b"])) === J(["a", ""]));

// validateTranslation
check("hợp lệ: mảng chuỗi đúng số dòng", J(validateTranslation(2, ["a", "b"])) === J(["a", "b"]));
check("hợp lệ: { lines: [...] }", J(validateTranslation(2, { lines: ["a", "b"] })) === J(["a", "b"]));
check("sai số dòng (thiếu / thừa) → null", validateTranslation(3, ["a", "b"]) === null && validateTranslation(1, ["a", "b"]) === null && validateTranslation(2, []) === null);
check("phần tử không phải chuỗi → null", validateTranslation(2, ["a", 5]) === null && validateTranslation(2, ["a", null]) === null && validateTranslation(1, [{ x: 1 }]) === null && validateTranslation(1, [["a"]]) === null);
check("không phải mảng / object có lines → null", [null, undefined, "x", 5, {}, { lines: "x" }, { line: ["a"] }].every((v) => validateTranslation(1, v) === null));
check("làm sạch: ký tự điều khiển bỏ, khoảng trắng gộp, cắt đầu cuối", J(validateTranslation(1, ["  he\u0000llo \n  world\t "])) === J(["hello world"]));
check("dòng quá dài bị cắt ở 400 ký tự", validateTranslation(1, ["a".repeat(900)])[0].length === TRANSLATE.lineMax);
check("HTML giữ nguyên là CHỮ (React tự thoát khi hiển thị)", validateTranslation(1, ["<img src=x onerror=alert(1)>"])[0] === "<img src=x onerror=alert(1)>");
check("dòng rỗng được chấp nhận (không làm hỏng cả nhóm)", J(validateTranslation(2, ["a", ""])) === J(["a", ""]));
check("không sửa đầu vào", (() => { const a = ["  x  "]; validateTranslation(1, a); return a[0] === "  x  "; })());

// prompt
check("system prompt: bắt buộc đúng số dòng + coi lời là dữ liệu không tin cậy", /exactly as many/.test(TRANSLATE_SYSTEM) && /untrusted/.test(TRANSLATE_SYSTEM) && /JSON/.test(TRANSLATE_SYSTEM));
const u = buildTranslateUser(["a \"quoted\"\nnew line", "b"], "Vietnamese");
check("prompt user: lời đi vào dạng chuỗi JSON (dấu nháy / xuống dòng bị thoát), có số dòng + ngôn ngữ", u.includes("2 lines into Vietnamese") && u.includes(JSON.stringify(["a \"quoted\"\nnew line", "b"])) && u.split("\n").length === 2, u);

// hash
check("sourceHash: sha256 hex 64 ký tự, ổn định, khác khi lời đổi 1 ký tự", sourceHash("abc").length === 64 && sourceHash("abc") === sourceHash("abc") && sourceHash("abc") !== sourceHash("abd") && sourceHash("abc") === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
check("sourceHash: xử lý Unicode (tiếng Việt)", sourceHash("Mưa") !== sourceHash("Mua") && sourceHash("").length === 64);

check("storedLang: mã hợp lệ → giữ; rác / rỗng / sai kiểu / mã đã bỏ → null (tắt dịch)", storedLang("vi") === "vi" && storedLang("ja") === "ja" && [null, undefined, "", "xx", "VI", 5, {}, "vi "].every((v) => storedLang(v) === null));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
