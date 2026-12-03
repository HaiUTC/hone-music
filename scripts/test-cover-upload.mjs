// Chạy: node scripts/test-cover-upload.mjs (Node >= 22.18)
import { coverKeyFor, COVER_MAX_BYTES, isCoverKey, parseCoverUpload } from "../src/use-cases/cover-upload.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const pid = "11111111-1111-1111-1111-111111111111";

check("jpeg/png/webp hợp lệ", ["image/jpeg", "image/png", "image/webp"].every((t) => !("error" in parseCoverUpload(t, 1000))));
check("gif / svg / pdf bị từ chối", ["image/gif", "image/svg+xml", "application/pdf", "", undefined].every((t) => "error" in parseCoverUpload(t, 1000)));
check("quá 5 MB bị từ chối, đúng 5 MB được", "error" in parseCoverUpload("image/png", COVER_MAX_BYTES + 1) && !("error" in parseCoverUpload("image/png", COVER_MAX_BYTES)));
check("size 0 / âm / không phải số nguyên bị từ chối", [0, -5, 1.5, "10", null].every((n) => "error" in parseCoverUpload("image/png", n)));
check("đuôi theo loại file", parseCoverUpload("image/jpeg", 10).ext === "jpg" && parseCoverUpload("image/webp", 10).ext === "webp");
const k = coverKeyFor(pid, "png");
check("key do mình cấp hợp lệ cho đúng playlist", k.startsWith(`covers/playlists/${pid}/`) && isCoverKey(pid, k), k);
check("key của playlist khác bị từ chối", !isCoverKey("22222222-2222-2222-2222-222222222222", k));
check("key lạ / path traversal / không phải chuỗi bị từ chối", ["avatars/x.png", `covers/playlists/${pid}/../x.png`, `covers/playlists/${pid}/abc.png`, `covers/playlists/${pid}/${crypto.randomUUID()}.exe`, null, 5].every((x) => !isCoverKey(pid, x)));
check("mỗi lần cấp key khác nhau", coverKeyFor(pid, "png") !== coverKeyFor(pid, "png"));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
