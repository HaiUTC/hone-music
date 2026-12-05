// Input của /api/queue/similar và /api/queue/mood. Chạy: node scripts/test-queue-input.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { parseSimilarQuery, parseMoodRequest, QUEUE_LIMITS } = await import("../src/use-cases/recommend/queue-input.ts");
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const q = (o) => new URLSearchParams(o);

check("similar: thiếu / sai track → lỗi", "error" in parseSimilarQuery(q({})) && "error" in parseSimilarQuery(q({ track: "abc" })) && "error" in parseSimilarQuery(q({ track: "' or 1=1" })));
check("similar: mặc định limit 10, seed / exclude rỗng", (() => { const r = parseSimilarQuery(q({ track: U(1) })).value; return r.limit === 10 && r.seed.length === 0 && r.exclude.length === 0 && r.track === U(1); })());
check("similar: limit kẹp 1..20; rác → mặc định", [["99", 20], ["0", 1], ["-5", 1], ["abc", 10], ["7.9", 7]].every(([v, want]) => parseSimilarQuery(q({ track: U(1), limit: v })).value.limit === want));
check("similar: seed bỏ id rác, bỏ chính track, tối đa 4", (() => { const r = parseSimilarQuery(q({ track: U(1), seed: [U(1), "xx", U(2), U(3), U(4), U(5), U(6)].join(",") })).value; return r.seed.join() === [U(2), U(3), U(4), U(5)].join(); })());
check("similar: exclude bỏ id rác + trùng, tối đa 50", (() => { const many = Array.from({ length: 80 }, (_, i) => U(i + 10)); const r = parseSimilarQuery(q({ track: U(1), exclude: [...many, "zz", many[0]].join(",") })).value; return r.exclude.length === QUEUE_LIMITS.excludeMax && !r.exclude.includes("zz"); })());

check("mood: body không phải object → lỗi", [null, undefined, "x", 3, []].every((b) => "error" in parseMoodRequest(b)));
check("mood: phải có ĐÚNG MỘT trong mood / prompt", "error" in parseMoodRequest({}) && "error" in parseMoodRequest({ mood: "chill", prompt: "gym" }));
check("mood: chip hợp lệ → kind mood, length mặc định 20", (() => { const r = parseMoodRequest({ mood: "chill" }).value; return r.kind === "mood" && r.mood === "chill" && r.length === 20; })());
check("mood: chip lạ / sai kiểu → lỗi", "error" in parseMoodRequest({ mood: "banana" }) && "error" in parseMoodRequest({ mood: 5 }) && "error" in parseMoodRequest({ mood: "__proto__" }));
check("mood: prompt gọn khoảng trắng, kind prompt", (() => { const r = parseMoodRequest({ prompt: "  tập   gym \n sáng " }).value; return r.kind === "prompt" && r.prompt === "tập gym sáng"; })());
check("mood: prompt rỗng / chỉ khoảng trắng / sai kiểu → lỗi; null coi như không gửi", "error" in parseMoodRequest({ prompt: "   " }) && "error" in parseMoodRequest({ prompt: 42 }) && parseMoodRequest({ mood: null, prompt: "gym" }).value?.kind === "prompt");
check("mood: prompt đúng 200 ký tự được, 201 bị từ chối", !("error" in parseMoodRequest({ prompt: "a".repeat(200) })) && "error" in parseMoodRequest({ prompt: "a".repeat(201) }));
check("mood: length kẹp 1..30; rác → 20", [[100, 30], [0, 1], [-2, 1], ["15", 15], ["x", 20], [12.9, 12]].every(([v, want]) => parseMoodRequest({ mood: "sad", length: v }).value.length === want));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
