// Test logic hàng đợi. Chạy: node scripts/test-player-store.mjs (Node >= 22.18, tự strip TS)
import { usePlayer } from "../src/stores/player-store.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const t = (id) => ({ id, title: id, artist: "a", cover: null, src: id });
const q = [t("a"), t("b"), t("c")];
const s = () => usePlayer.getState();
const reset = () => usePlayer.setState({ queue: [], index: 0, playing: false, shuffle: false, repeat: "off" });

reset(); s().toggle(); check("toggle khi rỗng: không phát", !s().playing);
s().play(q, 1); check("play(queue, 1)", s().index === 1 && s().playing);
s().toggle(); check("toggle → pause", !s().playing);
s().next(); check("next → c, đang phát", s().index === 2 && s().playing);
s().next(true); check("hết hàng đợi + repeat off (auto) → dừng", s().index === 2 && !s().playing);
s().play(q, 2); s().next(); check("next thủ công ở cuối → về đầu", s().index === 0 && s().playing);
s().play(q, 2); s().cycleRepeat(); s().next(true); check("repeat all: hết → về đầu", s().index === 0 && s().playing);
check("repeat quay vòng off→all→one→off", (s().cycleRepeat(), s().repeat === "one") && (s().cycleRepeat(), s().repeat === "off"));
s().play(q, 0); s().prev(); check("prev ở đầu → về cuối", s().index === 2);
s().play(q, 0); s().toggleShuffle();
let ok = true;
for (let i = 0; i < 200; i++) { const before = s().index; s().next(); if (s().index === before) ok = false; }
check("shuffle: không bao giờ lặp lại đúng bài hiện tại", ok);
const q5 = [t("a"), t("b"), t("c"), t("d"), t("e")];
s().play(q5, 1); s().jump(3); check("jump(3) → phát d", s().index === 3 && s().playing && s().queue[3].id === "d");
s().pause(); s().jump(0); check("jump đang pause → tự phát", s().index === 0 && s().playing);
s().jump(99); s().jump(-1); check("jump ngoài phạm vi: bỏ qua", s().index === 0);
s().play(q5, 1); s().remove(3);
check("remove bài sắp phát (d): hàng đợi a,b,c,e; bài hiện tại giữ nguyên", s().queue.map((x) => x.id).join() === "a,b,c,e" && s().index === 1 && s().queue[s().index].id === "b");
s().remove(1); s().remove(0); s().remove(99);
check("remove bài đang phát / bài đã qua / ngoài phạm vi: bỏ qua", s().queue.length === 4 && s().index === 1);
s().clearNext(); check("clearNext: giữ đến bài đang phát (a,b)", s().queue.map((x) => x.id).join() === "a,b" && s().index === 1);
s().clearNext(); check("clearNext khi hết bài sắp phát: không đổi", s().queue.length === 2);
s().setVolume(0.3); check("setVolume", s().volume === 0.3);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
