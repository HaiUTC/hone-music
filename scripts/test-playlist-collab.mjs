// Chủ playlist quản lý cộng tác viên: dịch lỗi RPC. Chạy: node scripts/test-playlist-collab.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { collabErrorMessage } = await import("../src/use-cases/playlist-collab.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const known = ["not_owner", "cannot_remove_owner", "not_a_member", "playlist_not_found", "not authenticated"];
const msgs = known.map((k) => collabErrorMessage(`ERROR: ${k}`));
check("mỗi mã lỗi của RPC có câu riêng (không trùng nhau, không phải câu chung)", new Set(msgs).size === known.length && msgs.every((m) => m !== collabErrorMessage("whatever")), JSON.stringify(msgs));
check("nhận mã nằm trong thông báo dài của Postgres", collabErrorMessage('P0001: not_owner (context: PL/pgSQL function remove_playlist_member line 9)') === collabErrorMessage("not_owner"));
check("lỗi lạ / rỗng / null → câu chung, không lộ chi tiết DB", [undefined, null, "", 'relation "x" does not exist', "permission denied for table playlist_members"].every((v) => collabErrorMessage(v) === "Something went wrong. Please try again."));
check("không câu nào chứa mã nội bộ kiểu snake_case", msgs.every((m) => !/[a-z]+_[a-z]+/.test(m)));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
