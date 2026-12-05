// Store nghe thử của admin (tách khỏi player người dùng). Chạy: node scripts/test-admin-preview-store.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { useAdminPreview: S } = await import("../src/stores/admin-preview-store.ts");
const { usePlayer } = await import("../src/stores/player-store.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const a = { id: "a", title: "A", src: "https://x/a.mp3" }, b = { id: "b", title: "B", artist: "Z", src: "https://x/b.mp3" };

check("ban đầu: không có bài, không phát", S.getState().current === null && !S.getState().playing);
S.getState().toggle();
check("toggle khi chưa có bài: không làm gì", S.getState().current === null && !S.getState().playing);
S.getState().play({ id: "n", title: "N", src: "" });
check("bài không có nguồn (src rỗng) bị bỏ qua", S.getState().current === null && !S.getState().playing);
S.getState().play(a);
check("play: đặt bài + đang phát", S.getState().current?.id === "a" && S.getState().playing);
S.getState().toggle();
check("toggle: tạm dừng nhưng giữ bài", S.getState().current?.id === "a" && !S.getState().playing);
S.getState().toggle();
check("toggle lần nữa: tiếp tục", S.getState().playing);
S.getState().play(b);
check("play bài khác: thay bài, đang phát", S.getState().current?.id === "b" && S.getState().current?.artist === "Z" && S.getState().playing);
S.getState().toggle(); S.getState().play(a);
check("đang tạm dừng mà bấm bài khác → phát bài đó", S.getState().current?.id === "a" && S.getState().playing);
S.getState().stop();
check("stop: xoá bài + dừng", S.getState().current === null && !S.getState().playing);
const before = JSON.stringify({ q: usePlayer.getState().queue, p: usePlayer.getState().playing });
S.getState().play(a); S.getState().toggle(); S.getState().stop();
check("KHÔNG đụng player của người dùng (hàng đợi / trạng thái phát giữ nguyên)", JSON.stringify({ q: usePlayer.getState().queue, p: usePlayer.getState().playing }) === before);

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
