// Chạy: node scripts/test-lyrics.mjs (Node >= 22.18)
import { isSyncedLyrics, pickLyrics, rankLyrics, toHit } from "../src/use-cases/lyrics.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

check("nhận dạng LRC: [mm:ss.xx], [m:ss], [mm:ss.xxx], có khoảng trắng đầu dòng", ["[00:12.50]la", "[1:05]la", "[01:02.345]la", "[ti:x]\n[00:01.00]la", "  [10:00.00]la"].every(isSyncedLyrics));
check("chữ thường / thẻ thông tin không phải synced", ["just words", "[ti:Title]\n[ar:Artist]\nwords", "", "[verse 1]\nla", "see [00:12.50] inline"].every((t) => !isSyncedLyrics(t)));

check("toHit: bài có cả hai → giữ cả hai", (() => { const h = toHit({ id: 1, trackName: "T", artistName: "A", duration: 200, syncedLyrics: "[00:01.00]hi", plainLyrics: "hi" }); return h?.syncedLyrics && h.plainLyrics && h.duration === 200; })());
check("toHit: syncedLyrics không phải LRC thì coi như không có; chỉ plain vẫn nhận", (() => { const h = toHit({ id: 1, trackName: "T", syncedLyrics: "no stamps", plainLyrics: "words" }); return !h.syncedLyrics && h.plainLyrics === "words"; })());
check("toHit: instrumental / rỗng / thiếu id → null", [{ id: 1, trackName: "T", instrumental: true, plainLyrics: null, syncedLyrics: null }, { id: 1, trackName: "T", plainLyrics: "  " }, { trackName: "T", plainLyrics: "x" }, null, "x"].every((r) => toHit(r) === null));

check("pickLyrics: ưu tiên Synced hơn Plain", pickLyrics({ id: 1, trackName: "T", artistName: "", duration: 0, syncedLyrics: "[00:01.00]a", plainLyrics: "a" }).kind === "synced" && pickLyrics({ id: 1, trackName: "T", artistName: "", duration: 0, plainLyrics: "a" }).kind === "plain");

const H = (id, artist, duration, kind) => ({ id, trackName: "Yellow", artistName: artist, duration, ...(kind === "s" ? { syncedLyrics: "[00:01.00]x", plainLyrics: "x" } : { plainLyrics: "x" }) });
const ids = (l) => l.map((h) => h.id).join(",");
check("rank: mọi Synced đứng trước Plain, dù Plain đúng nghệ sĩ + đúng thời lượng", ids(rankLyrics([H(1, "Coldplay", 269, "p"), H(2, "Other", 100, "s")], { artist: "Coldplay", duration: 269 })) === "2,1");
check("rank: cùng nhóm → đúng nghệ sĩ trước (không phân biệt hoa thường / dấu)", ids(rankLyrics([H(1, "Other", 269, "s"), H(2, "COLDPLAY", 300, "s")], { artist: "coldplay", duration: 269 })) === "2,1");
check("rank: cùng nhóm, cùng nghệ sĩ → thời lượng gần file nhất trước", ids(rankLyrics([H(1, "A", 100, "s"), H(2, "A", 268, "s"), H(3, "A", 400, "s")], { artist: "A", duration: 269 })) === "2,3,1");
check("rank: không có artist / duration → giữ thứ tự gốc trong từng nhóm", ids(rankLyrics([H(1, "A", 1, "p"), H(2, "B", 2, "s"), H(3, "C", 3, "p"), H(4, "D", 4, "s")], {})) === "2,4,1,3");
check("rank: không sửa mảng đầu vào", (() => { const a = [H(1, "A", 1, "p"), H(2, "B", 2, "s")]; rankLyrics(a, {}); return ids(a) === "1,2"; })());
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
