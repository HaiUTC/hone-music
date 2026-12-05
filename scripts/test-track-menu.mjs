// Menu bài (thuần logic): mục nào hiện / khoá, vị trí menu. Chạy: node scripts/test-track-menu.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { trackMenuItems, placeMenu } = await import("../src/use-cases/track-menu.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const T = (o = {}) => ({ src: "/s.mp3", artistHref: "/artist/1", ...o });
const state = (items, a) => items.find((i) => i.action === a)?.state;
const acts = (items) => items.map((i) => i.action).join();

let m = trackMenuItems(T(), { isPremium: false });
check("bài thường: queue, next, playlist, share, artist (không có Remove)", acts(m) === "queue,next,playlist,share,artist", acts(m));
check("bài thường: mọi mục bấm được", m.every((i) => i.state === "ok"));
check("nhãn đúng", J(m.map((i) => i.label)) === J(["Add to queue", "Play next", "Add to playlist", "Share", "Go to artist"]));
m = trackMenuItems(T(), { isPremium: false, playlistId: "p1" });
check("mở từ trong playlist → có 'Remove from this playlist' ở cuối", acts(m) === "queue,next,playlist,share,artist,remove" && m.at(-1).label === "Remove from this playlist");
check("playlistId rỗng / null → không có Remove", !acts(trackMenuItems(T(), { isPremium: false, playlistId: "" })).includes("remove") && !acts(trackMenuItems(T(), { isPremium: false, playlistId: null })).includes("remove"));
m = trackMenuItems(T({ access: "premium" }), { isPremium: false });
check("bài Premium + người Free: queue / next = locked; playlist / share vẫn ok", state(m, "queue") === "locked" && state(m, "next") === "locked" && state(m, "playlist") === "ok" && state(m, "share") === "ok", J(m));
check("bài Premium + người Premium: mọi mục ok", trackMenuItems(T({ access: "premium" }), { isPremium: true }).every((i) => i.state === "ok"));
check("bài Premium + chưa biết quyền (null) → KHÔNG khoá (như isLocked)", state(trackMenuItems(T({ access: "premium" }), { isPremium: null }), "queue") === "ok");
m = trackMenuItems(T({ src: "" }), { isPremium: true });
check("chưa có file nghe được: queue / next = unavailable; playlist / share vẫn ok", state(m, "queue") === "unavailable" && state(m, "next") === "unavailable" && state(m, "playlist") === "ok" && state(m, "share") === "ok");
check("src rỗng thắng khoá Premium (unavailable, không mời nâng cấp cho bài không phát được)", state(trackMenuItems(T({ src: "", access: "premium" }), { isPremium: false }), "queue") === "unavailable");
check("không có artistHref → không có 'Go to artist'", !acts(trackMenuItems(T({ artistHref: "" }), { isPremium: true })).includes("artist") && !acts(trackMenuItems(T({ artistHref: null }), { isPremium: true })).includes("artist") && !acts(trackMenuItems({ src: "/s" }, { isPremium: true })).includes("artist"));

// placeMenu
const V = { width: 1000, height: 700 }, S = { width: 240, height: 200 };
let p = placeMenu({ point: { x: 100, y: 100 } }, S, V);
check("chuột phải ở giữa: mở đúng tại con trỏ", p.left === 100 && p.top === 100, J(p));
p = placeMenu({ point: { x: 950, y: 100 } }, S, V);
check("chuột phải sát mép PHẢI: lật sang trái con trỏ, không tràn", p.left === 710 && p.left + S.width <= V.width - 8, J(p));
p = placeMenu({ point: { x: 100, y: 650 } }, S, V);
check("chuột phải sát mép DƯỚI: lật lên trên con trỏ, không tràn", p.top === 450 && p.top + S.height <= V.height - 8, J(p));
p = placeMenu({ point: { x: 990, y: 690 } }, S, V);
check("chuột phải ở góc dưới phải: lật cả hai chiều", p.left === 750 && p.top === 490, J(p));
p = placeMenu({ point: { x: 5, y: 5 } }, S, V);
check("chuột phải sát góc trên trái: giữ cách mép 8px", p.left === 8 && p.top === 8, J(p));
p = placeMenu({ rect: { left: 700, right: 740, top: 100, bottom: 130 } }, S, V);
check("nút '…': căn mép phải của nút, ngay dưới nút", p.left === 500 && p.top === 134, J(p));
p = placeMenu({ rect: { left: 700, right: 740, top: 600, bottom: 630 } }, S, V);
check("nút '…' sát đáy: lật lên trên nút", p.top === 396 && p.top + S.height <= 600, J(p));
p = placeMenu({ rect: { left: 0, right: 30, top: 100, bottom: 130 } }, S, V);
check("nút '…' sát mép trái: không tràn ra ngoài trái", p.left === 8, J(p));
p = placeMenu({ point: { x: 500, y: 300 } }, { width: 240, height: 900 }, V);
check("menu cao hơn màn hình: vẫn kẹp trong khung (top = margin)", p.top === 8, J(p));
check("kết quả luôn là số hữu hạn", [placeMenu({ point: { x: 0, y: 0 } }, S, V), placeMenu({ rect: { left: 0, right: 0, top: 0, bottom: 0 } }, S, V)].every((q) => Number.isFinite(q.left) && Number.isFinite(q.top)));

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
