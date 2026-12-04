// Chạy: node scripts/test-cover-upload.mjs (Node >= 22.18)
import { avatarKeyFor, isAvatarKey, artistImageKeyFor, coverKeyFor, COVER_MAX_BYTES, isArtistImageKey, isCoverKey, parseCoverUpload, UPLOAD_CACHE_CONTROL } from "../src/use-cases/cover-upload.ts";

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
const ak = artistImageKeyFor(pid, "webp");
check("ảnh nghệ sĩ: key hợp lệ cho đúng nghệ sĩ, nằm ở artists/<id>/", ak.startsWith(`artists/${pid}/`) && isArtistImageKey(pid, ak), ak);
check("ảnh nghệ sĩ: id khác / key ảnh bìa playlist / key lạ bị từ chối", !isArtistImageKey("22222222-2222-2222-2222-222222222222", ak) && !isArtistImageKey(pid, k) && !isCoverKey(pid, ak) && !isArtistImageKey(pid, `artists/${pid}/../x.png`) && !isArtistImageKey(pid, null));
const uk = avatarKeyFor(pid, "webp");
check("avatar user: key avatars/<userId>/<uuid>.<ext> hợp lệ cho đúng user", uk.startsWith(`avatars/${pid}/`) && isAvatarKey(pid, uk), uk);
check("avatar: user khác / key playlist / key nghệ sĩ / path traversal / link ngoài bị từ chối", !isAvatarKey("22222222-2222-2222-2222-222222222222", uk) && !isAvatarKey(pid, k) && !isAvatarKey(pid, ak) && !isCoverKey(pid, uk) && !isArtistImageKey(pid, uk) && !isAvatarKey(pid, `avatars/${pid}/../x.png`) && !isAvatarKey(pid, "https://evil.com/a.png") && !isAvatarKey(pid, null));
check("Cache-Control upload là immutable 1 năm", UPLOAD_CACHE_CONTROL === "public, max-age=31536000, immutable");
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
