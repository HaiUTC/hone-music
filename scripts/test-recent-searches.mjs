// Test lưu Recent searches + Recently played (localforage + IndexedDB giả lập), mỗi tài khoản một bản. Chạy: node scripts/test-recent-searches.mjs (Node >= 22.18)
import "fake-indexeddb/auto";
import { addRecent, clearRecents, getRecents, removeRecent, MAX_RECENT } from "../src/stores/recent-searches.ts";
import { addPlayed, getPlayed, MAX_PLAYED } from "../src/stores/recently-played.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const U = "user-a", V = "user-b";
const hit = (kind, id) => ({ kind, id, title: `${kind}-${id}`, subtitle: "", href: `/x/${id}`, image: null });

check("ban đầu rỗng", (await getRecents(U)).length === 0);
await addRecent(U, hit("song", "1")); await addRecent(U, hit("artist", "2"));
let l = await getRecents(U); check("mới nhất trước", l.map((x) => x.id).join() === "2,1", l.map((x) => x.id).join());
await addRecent(U, hit("song", "1")); l = await getRecents(U);
check("thêm lại mục cũ → lên đầu, không trùng", l.map((x) => x.id).join() === "1,2", l.map((x) => x.id).join());
await addRecent(U, hit("artist", "1")); l = await getRecents(U);
check("cùng id khác loại = mục khác", l.length === 3 && l[0].kind === "artist");
for (let i = 0; i < 30; i++) await addRecent(U, hit("song", `n${i}`));
l = await getRecents(U); check(`tối đa ${MAX_RECENT} mục`, l.length === 20 && l[0].id === "n29" && l[19].id === "n10", `${l.length} ${l[0]?.id} ${l[19]?.id}`);
l = await removeRecent(U, hit("song", "n29")); check("xoá 1 mục", l.length === 19 && !l.some((x) => x.id === "n29"));
l = await clearRecents(U); check("clear → rỗng", l.length === 0 && (await getRecents(U)).length === 0);
const tr = (id) => ({ id, title: id, artist: "a", artistHref: "/", cover: null, src: id });
check("played: ban đầu rỗng", (await getPlayed(U)).length === 0);
await addPlayed(U, tr("a")); await addPlayed(U, tr("b")); await addPlayed(U, tr("a"));
let p = await getPlayed(U); check("played: mới nhất trước, không trùng", p.map((x) => x.id).join() === "a,b", p.map((x) => x.id).join());
for (let i = 0; i < 30; i++) await addPlayed(U, tr(`t${i}`));
p = await getPlayed(U); check(`played: tối đa ${MAX_PLAYED} bài`, p.length === 20 && p[0].id === "t29" && p[19].id === "t10", `${p.length} ${p[0]?.id}`);
// tách theo tài khoản
await addRecent(V, hit("song", "v1")); await addPlayed(V, tr("v1"));
check("tài khoản khác không thấy recent / played của nhau", (await getRecents(V)).map((x) => x.id).join() === "v1" && (await getPlayed(V)).map((x) => x.id).join() === "v1" && !(await getRecents(U)).some((x) => x.id === "v1") && !(await getPlayed(U)).some((x) => x.id === "v1"));
await clearRecents(V);
check("xoá recent của B không đụng A", (await getRecents(V)).length === 0 && (await getPlayed(V)).length === 1 && (await getPlayed(U)).length === 20);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
