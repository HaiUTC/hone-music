// Máy trạng thái đo lượt nghe. Chạy: node scripts/test-play-tracker.mjs (Node >= 22.18, tự strip TS)
import { createPlayTracker, MAX_STEP_SEC, MIN_PLAYED_MS } from "../src/use-cases/play-tracker.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const T = "0b6c1e4a-1111-4222-8333-444455556666";
let seq = 0;
const mk = () => createPlayTracker(() => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`);
/** nghe liên tục từ `from` tới `to` (giây), mỗi mẫu cách 0.25s như timeupdate */
const play = (tr, from, to, step = 0.25) => { for (let t = from; t < to + 1e-9; t += step) tr.progress(t); };

// nghe liên tục
let tr = mk(); tr.start(T, 200); play(tr, 0, 30);
let e = tr.finish(false);
check("nghe liên tục 30s → playedMs ≈ 30000", e && Math.abs(e.playedMs - 30000) <= 1, JSON.stringify(e));
check("sự kiện mang trackId, completed=false, source mặc định other", e.trackId === T && e.completed === false && e.sourceType === "other" && e.sourceId === null);
check("sau finish không còn phiên (finish lần 2 → null)", !tr.active && tr.finish(false) === null);

// ≥ 60s
tr = mk(); tr.start(T, 240); play(tr, 0, 61); e = tr.finish(false);
check("nghe 61s → playedMs ≥ 60000 (server sẽ tính lượt)", e.playedMs >= 60000, e.playedMs);

// tạm dừng: currentTime đứng yên → không cộng
tr = mk(); tr.start(T, 200); play(tr, 0, 10);
for (let i = 0; i < 100; i++) tr.progress(10); // tạm dừng 100 mẫu cùng một vị trí
play(tr, 10, 15); e = tr.finish(false);
check("tạm dừng không cộng thời gian (chỉ 15s)", Math.abs(e.playedMs - 15000) <= 1, e.playedMs);

// tua
tr = mk(); tr.start(T, 300); play(tr, 0, 40); play(tr, 160, 185); e = tr.finish(false);
check("nghe 40s → tua 2 phút → nghe thêm 25s = 65s (đúng ví dụ plan)", Math.abs(e.playedMs - 65000) <= 1, e.playedMs);
tr = mk(); tr.start(T, 300); play(tr, 0, 10); tr.progress(300); e = tr.finish(true);
check("nghe 10s rồi tua tới cuối → completed bị từ chối (không phủ đủ bài)", e.playedMs < 11000 && e.completed === false, JSON.stringify(e));
tr = mk(); tr.start(T, 300); play(tr, 100, 130); play(tr, 20, 40); e = tr.finish(false);
check("tua lùi: bước lùi không cộng, nghe tiếp từ chỗ mới vẫn cộng (30s + 20s)", Math.abs(e.playedMs - 50000) <= 1, e.playedMs);
tr = mk(); tr.start(T, 300); tr.progress(0); tr.progress(MAX_STEP_SEC); tr.progress(MAX_STEP_SEC + MAX_STEP_SEC + 0.01); e = tr.finish(false);
check("bước đúng ngưỡng 2.5s được cộng, 2.51s thì không", Math.abs(e.playedMs - 2500) <= 1, e.playedMs);

// ngắn < 2s
tr = mk(); tr.start(T, 200); play(tr, 0, 1.5); check("phiên 1.5s → null (nhiễu)", tr.finish(false) === null);
tr = mk(); tr.start(T, 200); play(tr, 0, 2); e = tr.finish(false);
check("phiên đúng 2s → ghi (tín hiệu skip)", e && e.playedMs === MIN_PLAYED_MS, JSON.stringify(e));
tr = mk(); tr.start(T, 200); play(tr, 0, 30); e = tr.finish(false);
check("phiên 2–59s vẫn ghi, completed=false", e && e.playedMs >= 2000 && e.playedMs < 60000 && !e.completed);
tr = mk(); check("finish khi chưa start → null", tr.finish(true) === null);
tr = mk(); tr.start(T, 200); tr.progress(NaN); tr.progress(5); tr.progress(Infinity); check("mẫu NaN / Infinity bị bỏ qua", tr.finish(false) === null);

// bài ngắn nghe hết
tr = mk(); tr.start(T, 30); play(tr, 0, 29.75); e = tr.finish(true);
check("bài 30s nghe hết → completed=true (server tính lượt dù < 60s)", e && e.completed === true && e.playedMs < 60000, JSON.stringify(e));
tr = mk(); tr.start(T, 30); play(tr, 0, 29.75); e = tr.finish(false);
check("chưa hết bài (không truyền completed) → completed=false", e.completed === false);
tr = mk(); tr.start(T, 0); play(tr, 0, 29.75); e = tr.finish(true);
check("không biết thời lượng bài → không công nhận completed", e.completed === false);
tr = mk(); tr.start(T, NaN); for (let t = 0; t <= 20; t += 0.25) tr.progress(t, 20.5); e = tr.finish(true);
check("duration cập nhật từ progress: nghe 20s / 20.5s → completed", e.completed === true, JSON.stringify(e));

// repeat-one + đổi bài + id phiên
tr = mk(); tr.start(T, 30); play(tr, 0, 29.75); const first = tr.finish(true);
tr.start(T, 30); play(tr, 0, 29.75); const second = tr.finish(true);
check("repeat-one tách thành 2 phiên: mỗi vòng 1 sự kiện, sessionId khác nhau", first && second && first.sessionId !== second.sessionId && first.trackId === second.trackId);
const T2 = "1c7d2f5b-2222-4333-8444-555566667777";
tr = mk(); tr.start(T, 200); play(tr, 0, 20); const a = tr.finish(false); tr.start(T2, 200); play(tr, 0, 70); const b = tr.finish(false);
check("đổi bài giữa chừng: bài 1 ghi 20s, bài 2 ghi 70s, không lẫn nhau", Math.abs(a.playedMs - 20000) <= 1 && a.trackId === T && Math.abs(b.playedMs - 70000) <= 1 && b.trackId === T2);
tr = mk(); tr.start(T, 200); play(tr, 0, 10); tr.start(T2, 200); play(tr, 0, 5); e = tr.finish(false);
check("start khi phiên cũ chưa finish: phiên cũ bị bỏ, phiên mới đo từ 0 (5s)", e.trackId === T2 && Math.abs(e.playedMs - 5000) <= 1, JSON.stringify(e));
const ids = new Set(); for (let i = 0; i < 20; i++) { const t = createPlayTracker(); t.start(T, 100); play(t, 0, 5); ids.add(t.finish(false).sessionId); }
check("id mặc định (crypto.randomUUID) khác nhau mỗi phiên và đúng dạng uuid", ids.size === 20 && [...ids].every((i) => /^[0-9a-f-]{36}$/.test(i)));

// nguồn
tr = mk(); tr.start(T, 100, { type: "playlist", id: "2d8e3a6c-3333-4444-8555-666677778888" }); play(tr, 0, 5); e = tr.finish(false);
check("source playlist giữ type + id", e.sourceType === "playlist" && e.sourceId === "2d8e3a6c-3333-4444-8555-666677778888");
tr = mk(); tr.start(T, 100, { type: "search" }); play(tr, 0, 5); e = tr.finish(false);
check("source search: sourceId = null", e.sourceType === "search" && e.sourceId === null);
tr = mk(); tr.start(T, 100, { type: "liked", id: "x" }); play(tr, 0, 5); e = tr.finish(false);
check("source liked kèm id thừa → id bị bỏ", e.sourceType === "liked" && e.sourceId === null);
tr = mk(); tr.start(T, 100, null); play(tr, 0, 5); e = tr.finish(false);
check("source null → other", e.sourceType === "other");

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
