// Trọng số gu người nghe. Chạy: node scripts/test-taste-weights.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { TASTE, playWeight, likeWeight, tasteWeights } = await import("../src/use-cases/recommend/taste-weights.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const near = (a, b) => Math.abs(a - b) < 1e-9;
const NOW = new Date("2026-12-05T00:00:00Z");
const ago = (d) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const play = (trackId, playedMs, completed, counted, createdAt = ago(1)) => ({ trackId, playedMs, completed, counted, createdAt });
const none = { likes: [], plays: [], followedTrackIds: [] };

check("nghe hết bài = +0.6", playWeight({ playedMs: 200_000, completed: true, counted: true }) === 0.6);
check("đủ 60s chưa hết = +0.4", playWeight({ playedMs: 70_000, completed: false, counted: true }) === 0.4);
check("bỏ qua 2–59s = -0.5", playWeight({ playedMs: 2_000, completed: false, counted: false }) === -0.5 && playWeight({ playedMs: 59_999, completed: false, counted: false }) === -0.5);
check("dưới 2s (bấm nhầm) = 0", playWeight({ playedMs: 1_999, completed: false, counted: false }) === 0);
check("completed thắng bỏ qua (bài ngắn hết trong < 60s vẫn là thích)", playWeight({ playedMs: 30_000, completed: true, counted: true }) === 0.6);

check("like vừa xong = 1", near(likeWeight(ago(0), NOW), 1));
check("like sau 60 ngày = 0.5 (bán rã)", near(likeWeight(ago(60), NOW), 0.5));
check("like sau 120 ngày = 0.25", near(likeWeight(ago(120), NOW), 0.25));
check("like ở tương lai / ngày hỏng → 1, không thưởng thêm", near(likeWeight(ago(-5), NOW), 1) && near(likeWeight("rác", NOW), 1));

check("không tín hiệu → map rỗng", tasteWeights(none, NOW).size === 0);
check("like + nghe hết cộng dồn trên cùng bài", near(tasteWeights({ ...none, likes: [{ trackId: "a", createdAt: ago(0) }], plays: [play("a", 1, true, true)] }, NOW).get("a"), 1.6));
check("bỏ qua nhiều lần → âm", near(tasteWeights({ ...none, plays: [play("a", 5000, false, false), play("a", 5000, false, false)] }, NOW).get("a"), -1));
check("lượt nghe ngoài 90 ngày bị bỏ", tasteWeights({ ...none, plays: [play("a", 1, true, true, ago(91))] }, NOW).size === 0);
check("lượt nghe đúng 90 ngày vẫn tính", tasteWeights({ ...none, plays: [play("a", 1, true, true, ago(90))] }, NOW).has("a"));
check("lượt nghe có ngày hỏng bị bỏ (không đoán)", tasteWeights({ ...none, plays: [play("a", 1, true, true, "rác")] }, NOW).size === 0);
check("follow nghệ sĩ: +0.3 cho bài của họ, kể cả bài chưa có tín hiệu khác", near(tasteWeights({ ...none, followedTrackIds: ["z"] }, NOW).get("z"), TASTE.follow));
check("follow cộng thêm vào like; id follow lặp chỉ tính một lần", near(tasteWeights({ ...none, likes: [{ trackId: "a", createdAt: ago(0) }], followedTrackIds: ["a", "a"] }, NOW).get("a"), 1.3));
check("tổng đúng 0 (like mới +1, hai lần bỏ qua -1) thì bài không có mặt trong map", !tasteWeights({ ...none, likes: [{ trackId: "a", createdAt: ago(0) }], plays: [play("a", 5000, false, false), play("a", 5000, false, false)] }, NOW).has("a"));
check("hết bài (+0.6) rồi bỏ qua (-0.5) → còn dư +0.1", near(tasteWeights({ ...none, plays: [play("a", 1, true, true), play("a", 5000, false, false)] }, NOW).get("a"), 0.1));
check("không sửa đầu vào", (() => { const s = { ...none, followedTrackIds: ["a"] }; tasteWeights(s, NOW); return s.followedTrackIds.length === 1; })());
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
