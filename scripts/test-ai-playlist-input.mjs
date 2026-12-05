// Input + đặt tên của AI Playlist. Chạy: node scripts/test-ai-playlist-input.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { parseAiPlaylistInput, fallbackName, validateNaming, AI_PLAYLIST } = await import("../src/use-cases/recommend/ai-playlist-input.ts");
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

check("prompt sai kiểu / quá ngắn → lỗi", "error" in parseAiPlaylistInput({ prompt: 5 }) && "error" in parseAiPlaylistInput({ prompt: "  a " }) && "error" in parseAiPlaylistInput({ prompt: "ab" }));
check("prompt 3 ký tự được; gọn khoảng trắng", parseAiPlaylistInput({ prompt: "abc" }).value.prompt === "abc" && parseAiPlaylistInput({ prompt: "  chạy   bộ  \n sáng " }).value.prompt === "chạy bộ sáng");
check("prompt 200 ký tự được, 201 bị từ chối", !("error" in parseAiPlaylistInput({ prompt: "a".repeat(200) })) && "error" in parseAiPlaylistInput({ prompt: "a".repeat(201) }));
check("length mặc định 20; kẹp 5..30; rác → 20", parseAiPlaylistInput({ prompt: "gym" }).value.length === 20 && [[100, 30], [1, 5], ["12", 12], ["x", 20], [NaN, 20]].every(([v, want]) => parseAiPlaylistInput({ prompt: "gym", length: v }).value.length === want));

check("fallbackName: 'Mood: <prompt>' khi ngắn", fallbackName("gym sáng") === "Mood: gym sáng");
check("fallbackName: cắt gọn, có …, tối đa 50 ký tự", (() => { const n = fallbackName("x".repeat(300)); return n.length <= AI_PLAYLIST.nameMax && n.endsWith("…") && n.startsWith("Mood: "); })());
check("fallbackName: bỏ ký tự điều khiển", !/[\u0000-\u001f]/.test(fallbackName("a\u0000b\nc")));

check("validateNaming: hợp lệ", (() => { const r = validateNaming({ name: "Rainy Night Drive", description: "Slow songs for the road." }); return r.name === "Rainy Night Drive" && r.description === "Slow songs for the road."; })());
check("validateNaming: bỏ nháy bao quanh, cắt 50 / 160 ký tự", (() => { const r = validateNaming({ name: '"' + "n".repeat(80) + '"', description: "d".repeat(300) }); return r.name.length === 50 && !r.name.startsWith('"') && r.description.length === 160; })());
check("validateNaming: thiếu description → rỗng (vẫn hợp lệ)", validateNaming({ name: "X" }).description === "");
check("validateNaming: rác → null (thiếu name, name rỗng / chỉ nháy, sai kiểu, không phải object)", [null, "x", 3, {}, { name: 5 }, { name: "   " }, { name: '""' }].every((v) => validateNaming(v) === null));
check("validateNaming: mảng bọc 1 object", validateNaming([{ name: "Hi" }])?.name === "Hi");
check("validateNaming: bỏ ký tự điều khiển + gọn khoảng trắng", validateNaming({ name: "a\u0007  b\n c" }).name === "a b c");
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
