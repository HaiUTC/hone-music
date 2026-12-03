// Test lưu / khôi phục bài đang nghe (logic + localforage trên IndexedDB giả lập). Chạy: node scripts/test-playback-state.mjs (Node >= 22.18)
import "fake-indexeddb/auto";
import { makeSnapshot, parseSnapshot, MAX_QUEUE } from "../src/use-cases/playback-snapshot.ts";
import { loadPlayback, savePlayback } from "../src/stores/playback-state.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const t = (i) => ({ id: `id${i}`, title: `T${i}`, artist: "A", artistHref: "/artist/1", cover: null, src: `https://x/${i}.mp3` });
const q = (n) => Array.from({ length: n }, (_, i) => t(i));
const live = (queue, index = 0) => ({ queue, index, volume: 0.6, shuffle: true, repeat: "all" });

// makeSnapshot
check("hàng đợi rỗng → không lưu", makeSnapshot(live([]), 10) === null);
check("index sai → không lưu", makeSnapshot(live(q(3), 5), 1) === null && makeSnapshot(live(q(3), -1), 1) === null);
let s = makeSnapshot(live(q(5), 2), 83.4);
check("lưu đủ: queue, index, time, volume, shuffle, repeat", s.queue.length === 5 && s.index === 2 && s.time === 83.4 && s.volume === 0.6 && s.shuffle && s.repeat === "all");
check("time NaN / âm → 0", makeSnapshot(live(q(2)), NaN).time === 0 && makeSnapshot(live(q(2)), -3).time === 0);
s = makeSnapshot(live(q(1000), 500), 5);
check(`hàng đợi 1000 bài → chỉ lưu ${MAX_QUEUE} bài quanh bài đang nghe`, s.queue.length === MAX_QUEUE && s.queue[s.index].id === "id500", `${s.queue.length} ${s.index}`);
s = makeSnapshot(live(q(1000), 0), 0); check("bài đầu hàng đợi dài: cửa sổ bắt đầu từ 0", s.queue[0].id === "id0" && s.index === 0);
s = makeSnapshot(live(q(1000), 999), 0); check("bài cuối hàng đợi dài: cửa sổ kết thúc ở bài cuối", s.queue.at(-1).id === "id999" && s.queue[s.index].id === "id999" && s.queue.length === MAX_QUEUE);

// parseSnapshot
const good = { ...makeSnapshot(live(q(3), 1), 42) };
check("snapshot hợp lệ đi qua nguyên vẹn", JSON.stringify(parseSnapshot(good)) === JSON.stringify(good));
check("rác / null / thiếu queue → null", [null, undefined, 5, "x", {}, { queue: [] }, { queue: "a" }].every((x) => parseSnapshot(x) === null));
check("bài thiếu src / sai kiểu → null", parseSnapshot({ ...good, queue: [{ ...t(1), src: "" }] }) === null && parseSnapshot({ ...good, queue: [{ ...t(1), id: 5 }] }) === null);
check("quá dài → null", parseSnapshot({ ...good, queue: q(MAX_QUEUE + 1) }) === null);
const bad = parseSnapshot({ ...good, index: 99, time: -1, volume: 7, shuffle: "yes", repeat: "x" });
check("index/time/volume/shuffle/repeat hỏng → về mặc định", bad.index === 0 && bad.time === 0 && bad.volume === 1 && bad.shuffle === false && bad.repeat === "off", JSON.stringify(bad));
check("artist rỗng vẫn hợp lệ, cover chuỗi hợp lệ", !!parseSnapshot({ ...good, queue: [{ ...t(1), artist: "", cover: "https://c/x.webp" }] }));

// IndexedDB
check("chưa lưu gì → null", (await loadPlayback("u1")) == null);
await savePlayback("u1", good);
const back = parseSnapshot(await loadPlayback("u1"));
check("lưu rồi đọc lại đúng bài + đúng thời điểm", back.queue[back.index].id === "id1" && back.time === 42 && back.shuffle === good.shuffle);
check("mỗi tài khoản một bản riêng", (await loadPlayback("u2")) == null);
await savePlayback("u1", { ...good, time: 99 });
check("ghi đè bản cũ", parseSnapshot(await loadPlayback("u1")).time === 99);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
