// Kiểm tra đầu vào tạo nhạc AI + dựng body kie.ai (thuần). Chạy: node scripts/test-ai-music-input.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { parseGenerateInput, buildKieInput, jobLabel, TITLE_MAX, PROMPT_MAX, STYLE_MAX, LYRICS_MAX, MAX_IN_FLIGHT } = await import("../src/use-cases/ai-music/input.ts");
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const bad = (raw) => { const r = parseGenerateInput(raw); return r.ok ? null : r.error; };

// simple
let r = parseGenerateInput({ mode: "simple", prompt: "  An upbeat acoustic song about a road trip  ", instrumental: false });
check("simple hợp lệ: cắt khoảng trắng", r.ok && r.value.prompt === "An upbeat acoustic song about a road trip" && r.value.instrumental === false, J(r));
check("simple: instrumental chỉ nhận đúng true (chuỗi 'true' không tính)", parseGenerateInput({ mode: "simple", prompt: "abc", instrumental: "true" }).value.instrumental === false);
check("simple: quá ngắn bị từ chối", !!bad({ mode: "simple", prompt: "ab" }));
check("simple: trống / chỉ khoảng trắng bị từ chối", !!bad({ mode: "simple", prompt: "   " }) && !!bad({ mode: "simple" }));
check(`simple: quá ${PROMPT_MAX} ký tự bị từ chối, đúng ${PROMPT_MAX} thì được`, !!bad({ mode: "simple", prompt: "a".repeat(PROMPT_MAX + 1) }) && parseGenerateInput({ mode: "simple", prompt: "a".repeat(PROMPT_MAX) }).ok);
check("kiểu dữ liệu rác (null / số / mảng / chuỗi) không ném, báo lỗi", [null, 5, [], "x", undefined].every((v) => !!bad(v)));
check("mode lạ bị từ chối", !!bad({ mode: "hack", prompt: "abcdef" }));
check("simple: prompt không phải chuỗi bị từ chối (không ném)", !!bad({ mode: "simple", prompt: { a: 1 } }));

// custom
r = parseGenerateInput({ mode: "custom", title: " Night Drive ", style: "synthwave, 80s", lyrics: "la la\r\nla", instrumental: false, vocalGender: "f" });
check("custom hợp lệ: chuẩn hoá xuống dòng, giữ giọng", r.ok && r.value.title === "Night Drive" && r.value.lyrics === "la la\nla" && r.value.vocalGender === "f", J(r));
check("custom: thiếu title bị từ chối", !!bad({ mode: "custom", title: " ", style: "pop" }));
check(`custom: title quá ${TITLE_MAX} ký tự bị từ chối`, !!bad({ mode: "custom", title: "t".repeat(TITLE_MAX + 1), style: "pop" }));
check("custom: phải có style hoặc lyrics", !!bad({ mode: "custom", title: "x", style: "", lyrics: "" }));
check("custom: chỉ style, không lời → được", parseGenerateInput({ mode: "custom", title: "x", style: "lofi" }).ok);
check("custom: chỉ lyrics, không style → được", parseGenerateInput({ mode: "custom", title: "x", lyrics: "hello" }).ok);
check(`custom: style > ${STYLE_MAX} / lyrics > ${LYRICS_MAX} bị từ chối`, !!bad({ mode: "custom", title: "x", style: "s".repeat(STYLE_MAX + 1) }) && !!bad({ mode: "custom", title: "x", lyrics: "l".repeat(LYRICS_MAX + 1) }));
r = parseGenerateInput({ mode: "custom", title: "x", style: "ambient", lyrics: "ignored", instrumental: true, vocalGender: "m" });
check("custom + instrumental: bỏ lời và giọng hát", r.ok && r.value.lyrics === "" && r.value.vocalGender === null, J(r));
check("custom + instrumental chỉ có lời (không style) → lỗi vì không còn gì để tạo", !!bad({ mode: "custom", title: "x", lyrics: "only lyrics", instrumental: true }));
check("custom: giọng lạ → null (không gửi)", parseGenerateInput({ mode: "custom", title: "x", style: "pop", vocalGender: "x" }).value.vocalGender === null);

// body kie.ai
check("body simple: custom_mode=false, chỉ prompt, KHÔNG có tham số chỉ-custom", J(buildKieInput({ mode: "simple", prompt: "hi there", instrumental: false })) === J({ custom_mode: false, instrumental: false, model: "V6", prompt: "hi there" }));
const c = buildKieInput({ mode: "custom", title: "T", style: "pop", lyrics: "", instrumental: false, vocalGender: "m" });
check("body custom: có title, style, vocal_gender; không gửi lyrics rỗng", c.custom_mode === true && c.title === "T" && c.style === "pop" && c.vocal_gender === "m" && !("lyrics" in c), J(c));
check("body custom: không có image_urls / audio_urls (chỉ hợp lệ ở simple)", !("image_urls" in c) && !("audio_urls" in c));
check("body instrumental truyền đúng", buildKieInput({ mode: "custom", title: "T", style: "pop", lyrics: "", instrumental: true, vocalGender: null }).instrumental === true);

check("jobLabel gọn: gộp khoảng trắng, cắt 60 ký tự có …", jobLabel({ mode: "simple", prompt: "a  b\n c", instrumental: false }) === "a b c" && jobLabel({ mode: "simple", prompt: "x".repeat(100), instrumental: false }).length === 60);
check("trần đồng thời là 2", MAX_IN_FLIGHT === 2);

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
