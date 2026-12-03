// Test lưu Recent searches + Recently played (localforage + IndexedDB giả lập). Chạy: node scripts/test-recent-searches.mjs (Node >= 22.18)
import "fake-indexeddb/auto";
import { addRecent, clearRecents, getRecents, removeRecent, MAX_RECENT } from "../src/stores/recent-searches.ts";
import { addPlayed, getPlayed, MAX_PLAYED } from "../src/stores/recently-played.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const hit = (kind, id) => ({ kind, id, title: `${kind}-${id}`, subtitle: "", href: `/x/${id}`, image: null });

check("ban đầu rỗng", (await getRecents()).length === 0);
await addRecent(hit("song", "1")); await addRecent(hit("artist", "2"));
let l = await getRecents(); check("mới nhất trước", l.map((x) => x.id).join() === "2,1", l.map((x) => x.id).join());
await addRecent(hit("song", "1")); l = await getRecents();
check("thêm lại mục cũ → lên đầu, không trùng", l.map((x) => x.id).join() === "1,2", l.map((x) => x.id).join());
await addRecent(hit("artist", "1")); l = await getRecents();
check("cùng id khác loại = mục khác", l.length === 3 && l[0].kind === "artist");
for (let i = 0; i < 30; i++) await addRecent(hit("song", `n${i}`));
l = await getRecents(); check(`tối đa ${MAX_RECENT} mục`, l.length === 20 && l[0].id === "n29" && l[19].id === "n10", `${l.length} ${l[0]?.id} ${l[19]?.id}`);
l = await removeRecent(hit("song", "n29")); check("xoá 1 mục", l.length === 19 && !l.some((x) => x.id === "n29"));
l = await clearRecents(); check("clear → rỗng", l.length === 0 && (await getRecents()).length === 0);
const tr = (id) => ({ id, title: id, artist: "a", artistHref: "/", cover: null, src: id });
check("played: ban đầu rỗng", (await getPlayed()).length === 0);
await addPlayed(tr("a")); await addPlayed(tr("b")); await addPlayed(tr("a"));
let p = await getPlayed(); check("played: mới nhất trước, không trùng", p.map((x) => x.id).join() === "a,b", p.map((x) => x.id).join());
for (let i = 0; i < 30; i++) await addPlayed(tr(`t${i}`));
p = await getPlayed(); check(`played: tối đa ${MAX_PLAYED} bài`, p.length === 20 && p[0].id === "t29" && p[19].id === "t10", `${p.length} ${p[0]?.id}`);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
