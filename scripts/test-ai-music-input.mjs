// Kiểm tra đầu vào tạo nhạc AI + dựng body kie.ai (thuần). Chạy: node scripts/test-ai-music-input.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { parseGenerateInput, buildKieInput, buildCoverInput, coverTitle, jobLabel, TITLE_MAX, PROMPT_MAX, STYLE_MAX, LYRICS_MAX, MAX_IN_FLIGHT } = await import("../src/use-cases/ai-music/input.ts");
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

// cover
const ID = "123e4567-e89b-42d3-a456-426614174000";
r = parseGenerateInput({ mode: "cover", trackId: ID, style: " slow acoustic ", instrumental: false, vocalGender: "f" });
check("cover hợp lệ: giữ bài, chỉ dẫn, giọng", r.ok && r.value.trackId === ID && r.value.style === "slow acoustic" && r.value.vocalGender === "f", J(r));
check("cover: thiếu bài / id rác / thiếu chỉ dẫn / chỉ dẫn quá dài bị từ chối", !!bad({ mode: "cover", style: "pop" }) && !!bad({ mode: "cover", trackId: "../x", style: "pop" }) && !!bad({ mode: "cover", trackId: ID, style: " " }) && !!bad({ mode: "cover", trackId: ID, style: "s".repeat(STYLE_MAX + 1) }));
const src = { title: "Stay", lyrics: "line one\nline two", url: "https://r2.example/x.mp3?sig=1", duration: 200 };
check("body cover: đúng tên trường của docs, gửi lời + giọng", J(buildCoverInput(r.value, src)) === J({ upload_url: src.url, instrumental: false, model: "V6", title: "Stay (AI cover)", style: "slow acoustic", lyrics: src.lyrics, vocal_gender: "f" }), J(buildCoverInput(r.value, src)));
const inst = buildCoverInput(parseGenerateInput({ mode: "cover", trackId: ID, style: "piano", instrumental: true, vocalGender: "m" }).value, src);
check("body cover instrumental: KHÔNG gửi lời / giọng (docs cấm)", inst.instrumental === true && !("lyrics" in inst) && !("vocal_gender" in inst), J(inst));
check("tên bản cover không vượt giới hạn tiêu đề", coverTitle("t".repeat(200)).length <= TITLE_MAX && coverTitle("t".repeat(200)).endsWith("(AI cover)"));
check("jobLabel của cover dùng tên bài nguồn", jobLabel(r.value, "Stay") === "Stay (AI cover)");

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
