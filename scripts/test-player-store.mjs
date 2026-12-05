// Test logic hàng đợi. Chạy: node scripts/test-player-store.mjs (Node >= 22.18, tự strip TS)
import "./lib/ts-alias.mjs"; // player-store import entitlement-store / upgrade-store bằng alias "@/"
const { usePlayer } = await import("../src/stores/player-store.ts");
const { useEntitlement } = await import("../src/stores/entitlement-store.ts");
const { useUpgrade } = await import("../src/stores/upgrade-store.ts");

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
// source (thống kê): tham số tuỳ chọn, không đổi hành vi phát
usePlayer.setState({ source: null });
s().play(q, 0); check("play không truyền source → source = null", s().source === null && s().playing && s().queue.length === 3);
s().play(q, 1, { type: "playlist", id: "p1" }); check("play(queue, i, source) lưu source", s().source?.type === "playlist" && s().source?.id === "p1" && s().index === 1);
s().next(); s().jump(0); s().toggle(); check("next / jump / toggle giữ nguyên source", s().source?.id === "p1");
s().play(q, 0); check("play lần sau không truyền source → xoá source cũ", s().source === null);

// ── Khoá bài Premium (người Free). Chưa biết quyền (null) → các test phía trên đã chứng minh hành vi y như cũ.
const P = (id) => ({ ...t(id), access: "premium" }); // bài Premium
const ent = (v) => useEntitlement.setState({ isPremium: v });
const dlg = () => useUpgrade.getState();
const closeDlg = () => useUpgrade.setState({ open: false, reason: null });
const ids = () => s().queue[s().index]?.id;

// ── append / playNext / move
const X = (id) => t(id);
reset(); usePlayer.setState({ source: null });
check("append khi hàng đợi RỖNG → phát luôn bài đầu, source = queue", s().append([X("x"), X("y")]) === 2 && s().queue.map((q) => q.id).join() === "x,y" && s().index === 0 && s().playing && s().source?.type === "queue");
s().play(q5, 1, { type: "playlist", id: "p9" });
check("append: thêm cuối, không đổi bài đang phát / index / playing / source", s().append([X("x"), X("y")]) === 2 && s().queue.map((q) => q.id).join() === "a,b,c,d,e,x,y" && s().index === 1 && s().playing && s().source?.id === "p9");
check("append unique: bỏ bài đã có (x) → chỉ thêm z; trả đúng số bài thêm", s().append([X("x"), X("z"), X("z")], { unique: true }) === 1 && s().queue.map((q) => q.id).join() === "a,b,c,d,e,x,y,z");
check("append unique mà không còn bài mới → trả 0, hàng đợi không đổi", s().append([X("x")], { unique: true }) === 0 && s().queue.length === 8);
check("append không unique: cho phép trùng (Add to queue hai lần)", s().append([X("x")]) === 1 && s().queue.filter((q) => q.id === "x").length === 2);
check("append mảng rỗng → 0, không đổi gì", s().append([]) === 0 && s().queue.length === 9);
s().play(q5, 1);
check("playNext: chèn ngay sau bài đang phát; index / playing giữ nguyên", s().playNext([X("x"), X("y")]) === 2 && s().queue.map((q) => q.id).join() === "a,b,x,y,c,d,e" && s().index === 1 && s().playing);
s().next(); check("sau playNext, next → phát đúng bài vừa chèn (x)", s().queue[s().index].id === "x");
s().play(q5, 4); s().playNext([X("z")]);
check("playNext khi đang ở bài CUỐI → thành bài kế tiếp", s().queue.map((q) => q.id).join() === "a,b,c,d,e,z" && (s().next(), s().queue[s().index].id === "z"));
reset(); check("playNext khi hàng đợi rỗng → phát luôn", s().playNext([X("x")]) === 1 && s().queue.length === 1 && s().playing);
s().play(q5, 1); usePlayer.setState({ shuffle: true }); s().append([X("x")]); s().playNext([X("y")]);
check("append / playNext không đổi shuffle / repeat", s().shuffle === true && s().repeat === "off"); usePlayer.setState({ shuffle: false });
s().play(q5, 1);
s().move(4, 2); check("move(4, 2): e lên ngay sau bài đang phát", s().queue.map((q) => q.id).join() === "a,b,e,c,d" && s().index === 1);
s().move(1, 3); s().move(0, 3); s().move(3, 1); s().move(9, 2); s().move(2, 2);
check("move: kéo bài đang phát / đã qua / thả vào chỗ đã qua / ngoài phạm vi / cùng chỗ → bỏ qua", s().queue.map((q) => q.id).join() === "a,b,e,c,d" && s().index === 1);
s().play(q5, 0); s().move(3, 1); s().play(q5, 2); s().move(4, 3);
check("move: bài đang phát vẫn đúng sau khi kéo ở phía sau", s().queue[s().index].id === "c" && s().queue.map((q) => q.id).join() === "a,b,c,e,d");
s().play(q5, 1, { type: "playlist", id: "p9" });
s().append([X("m1"), X("m2")], { unique: true, smart: true });
check("append smart: bài thêm mang smart:true, bài gốc thì không; source của hàng đợi giữ nguyên", s().queue.filter((q) => q.smart).map((q) => q.id).join() === "m1,m2" && s().queue.slice(0, 5).every((q) => !q.smart) && s().source?.id === "p9");
check("append smart + unique: bài đã có (a) không thành bài smart", (() => { s().append([X("a"), X("m3")], { unique: true, smart: true }); return s().queue.filter((q) => q.smart).map((q) => q.id).join() === "m1,m2,m3"; })());
check("replaceNext: thay hết bài sắp phát, giữ a,b; trả số bài sắp phát mới", s().replaceNext([X("n1"), X("n2"), X("n3")], { smart: true }) === 3 && s().queue.map((q) => q.id).join() === "a,b,n1,n2,n3" && s().queue.slice(2).every((q) => q.smart) && s().index === 1 && s().playing);
check("replaceNext rỗng → chỉ còn đến bài đang phát; trả 0", s().replaceNext([]) === 0 && s().queue.map((q) => q.id).join() === "a,b");
reset(); check("replaceNext khi hàng đợi rỗng → không làm gì, trả 0", s().replaceNext([X("n1")]) === 0 && s().queue.length === 0);
s().play(q5, 2); s().replaceNext([X("n1"), X("c")]);
check("replaceNext không tạo lại bài đang phát (c) phía sau", s().queue.map((q) => q.id).join() === "a,b,c,n1");
s().play(q5, 0, { type: "playlist", id: "p1" }); s().append([X("m")], { smart: true }); s().play(q5, 0);
check("play() hàng đợi mới: không còn cờ smart nào", s().queue.every((q) => !q.smart));
check("append bài PREMIUM cho người Free: vẫn thêm được (bị nhảy qua khi phát, không lỗi)", (() => { ent(false); s().play(q5, 0); const n = s().append([{ ...X("p"), access: "premium" }]); ent(null); return n === 1 && s().queue.at(-1).id === "p"; })());


ent(null); closeDlg(); reset();
s().play([P("a"), t("b")], 0); check("chưa biết quyền (null): bài Premium vẫn phát, không mở dialog", ids() === "a" && s().playing && !dlg().open);
ent(true); closeDlg(); reset();
s().play([P("a"), t("b")], 0); check("người Premium: bài Premium phát bình thường", ids() === "a" && s().playing && !dlg().open);
s().next(); s().prev(); s().jump(0); check("người Premium: next / prev / jump không bị khoá, không dialog", ids() === "a" && !dlg().open);

ent(false); closeDlg(); reset();
const mixed = [P("a"), t("b"), P("c"), t("d")];
s().play(mixed, 0); check("Free: 'Play all' mà bài đầu Premium → bắt đầu ở bài free đầu tiên (b), không dialog", ids() === "b" && s().playing && !dlg().open);
s().next(); check("Free: next nhảy qua bài Premium (c) → d", ids() === "d");
s().next(true); check("Free: hết hàng đợi + repeat off (auto) → dừng", ids() === "d" && !s().playing && !dlg().open);
s().play(mixed, 3); s().next(); check("Free: next thủ công ở cuối → quay về bài nghe được đầu tiên (b), bỏ qua a", ids() === "b" && s().playing);
s().play(mixed, 1); s().prev(); check("Free: prev ở đầu → quay vòng, bỏ qua Premium → d", ids() === "d");
s().jump(2); check("Free: jump vào bài Premium → không đổi bài + mở dialog có tên bài", ids() === "d" && dlg().open && /c/.test(dlg().reason ?? ""));
closeDlg(); s().jump(1); check("Free: jump vào bài free vẫn được", ids() === "b" && !dlg().open);

closeDlg(); reset(); s().play([P("a"), P("b")], 0);
check("Free: hàng đợi toàn bài Premium → KHÔNG phát, mở dialog", s().queue.length === 0 && !s().playing && dlg().open);
closeDlg(); reset(); s().play([t("x"), P("y")], 0); s().next();
check("Free: chỉ còn bài Premium phía sau, next thủ công → quay lại chính bài free (không kẹt, không dialog)", ids() === "x" && s().playing && !dlg().open);
closeDlg(); reset(); usePlayer.setState({ queue: [P("a"), P("b")], index: 0, playing: false });
s().next(); check("Free: toàn bài Premium, next thủ công → mở dialog, không đổi bài", s().index === 0 && !s().playing && dlg().open);
closeDlg(); usePlayer.setState({ playing: true }); s().next(true);
check("Free: toàn bài Premium, next tự động → chỉ dừng, KHÔNG bật dialog", !s().playing && !dlg().open);
closeDlg(); reset(); s().play([t("a"), P("b"), t("c")], 0); s().toggleShuffle();
let seenLocked = false;
for (let i = 0; i < 300; i++) { s().next(); if (ids() === "b") seenLocked = true; }
check("Free + shuffle: không bao giờ nhảy vào bài Premium", !seenLocked);
closeDlg(); reset(); usePlayer.setState({ queue: [t("a"), P("b")], index: 0, playing: true, shuffle: true });
s().next(); check("Free + shuffle: chỉ còn bài Premium để chọn → mở dialog, đứng yên", ids() === "a" && dlg().open);
ent(null); closeDlg(); reset();
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
