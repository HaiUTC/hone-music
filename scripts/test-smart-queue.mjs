// Autoplay phía trình duyệt (thuần logic): khi nào xin thêm bài + tham số xin. Chạy: node scripts/test-smart-queue.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { shouldFetchAutoplay, similarParams, fetchKey } = await import("../src/use-cases/smart-queue.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const base = { enabled: true, premium: true, playing: true, repeat: "off", shuffle: false, queueLen: 5, index: 4, lastKey: null, inFlight: false };
const go = (o = {}, id = "t4") => shouldFetchAutoplay({ ...base, ...o }, id);

check("bài cuối hàng đợi, mọi điều kiện đủ → xin", go());
check("còn đúng 1 bài sắp phát (index 3 / 5 bài) → xin", go({ index: 3 }, "t3"));
check("còn 2 bài sắp phát → CHƯA xin", !go({ index: 2 }, "t2"));
check("hàng đợi 1 bài, đang phát nó → xin", go({ queueLen: 1, index: 0 }, "t0"));
check("tắt Autoplay → không xin", !go({ enabled: false }));
check("Free (premium false) → không xin", !go({ premium: false }));
check("chưa biết quyền (null) → không xin (tránh 403)", !go({ premium: null }));
check("đang tạm dừng → không xin (mở lại trang với hàng đợi cũ không gọi API)", !go({ playing: false }));
check("repeat all → không xin", !go({ repeat: "all" }));
check("repeat one → không xin", !go({ repeat: "one" }));
check("shuffle bật → không xin", !go({ shuffle: true }));
check("đang có một lần xin chạy → không xin chồng", !go({ inFlight: true }));
check("đã xin cho đúng tình huống này (cùng bài + cùng độ dài) → không xin lại", !go({ lastKey: fetchKey("t4", 5) }));
check("sau khi hàng đợi dài ra (5 → 9) rồi lại tới bài cuối → xin lại", go({ queueLen: 9, index: 8, lastKey: fetchKey("t4", 5) }, "t8"));
check("khoá đã xin là của bài khác → xin", go({ lastKey: fetchKey("t3", 5) }));
check("không có bài hiện tại / hàng đợi rỗng / index lệch → không xin", !go({}, null) && !go({}, "") && !go({ queueLen: 0, index: 0 }) && !go({ index: 7 }) && !go({ index: -1 }));
check("fetchKey khác nhau theo bài và theo độ dài", fetchKey("a", 1) !== fetchKey("a", 2) && fetchKey("a", 1) !== fetchKey("b", 1));

// similarParams
const Q = (n) => Array.from({ length: n }, (_, i) => ({ id: `t${i}` }));
let p = similarParams(Q(8), 6);
check("track = bài đang phát; limit mặc định 10", p.get("track") === "t6" && p.get("limit") === "10", p.toString());
check("seed = tối đa 4 bài ngay trước, gần nhất trước (t5,t4,t3,t2)", p.get("seed") === "t5,t4,t3,t2", p.get("seed"));
check("exclude gồm các bài còn lại trong hàng đợi, không có bài hiện tại", !p.get("exclude").split(",").includes("t6") && p.get("exclude").split(",").length === 7, p.get("exclude"));
check("exclude sắp theo độ gần bài hiện tại (t5 / t7 trước t0)", p.get("exclude").split(",").slice(0, 2).sort().join() === "t5,t7" && p.get("exclude").split(",").at(-1) === "t0", p.get("exclude"));
p = similarParams(Q(1), 0);
check("hàng đợi 1 bài: không có seed / exclude", p.get("track") === "t0" && !p.has("seed") && !p.has("exclude"));
p = similarParams(Q(200), 199, 15);
check("hàng đợi dài: exclude ≤ 50 và gần nhất trước; seed ≤ 4; limit theo tham số", p.get("exclude").split(",").length === 50 && p.get("exclude").split(",")[0] === "t198" && p.get("seed").split(",").length === 4 && p.get("limit") === "15", `${p.get("exclude").split(",").length}`);
p = similarParams([{ id: "a" }, { id: "b" }, { id: "a" }, { id: "c" }], 3);
check("id trùng trong hàng đợi chỉ xuất hiện một lần; seed không chứa bài hiện tại", p.get("seed") === "a,b" && p.get("exclude") === "a,b", `${p.get("seed")} | ${p.get("exclude")}`);
check("index ngoài hàng đợi → null", similarParams(Q(3), 5) === null && similarParams([], 0) === null);
// khớp parser của server
const { parseSimilarQuery } = await import("../src/use-cases/recommend/queue-input.ts");
const U = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const real = similarParams(Array.from({ length: 120 }, (_, i) => ({ id: U(i) })), 100);
const parsed = parseSimilarQuery(real);
check("server (parseSimilarQuery) chấp nhận đúng tham số này: seed 4, exclude 50, limit 10", !parsed.error && parsed.value.track === U(100) && parsed.value.seed.length === 4 && parsed.value.exclude.length === 50 && parsed.value.limit === 10, J(parsed));

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
