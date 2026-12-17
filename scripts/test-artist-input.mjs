// Chạy: node scripts/test-artist-input.mjs (Node >= 22.18)
import { parseArtistInput } from "../src/use-cases/artist-input.ts";
import { hasDuplicateArtistImages, parseArtistImages, staleArtistImages } from "../src/use-cases/cover-upload.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const parse = (i) => parseArtistInput({ region: "vn", ...i });
const ok = (i) => parse(i).value;
check("thiếu / sai quốc tịch bị từ chối", ["", "VN", "us", "Vietnam", undefined].every((region) => "error" in parseArtistInput({ name: "A", bio: "", region })));
check("cắt khoảng trắng tên + bio", JSON.stringify(ok({ name: "  Demo  ", bio: "  hi " })) === '{"name":"Demo","bio":"hi","region":"vn"}');
check("bio rỗng / chỉ khoảng trắng → null", ok({ name: "A", bio: "   " }).bio === null);
check("tên rỗng / chỉ khoảng trắng bị từ chối", ["", "   "].every((name) => "error" in parse({ name, bio: "" })));
check("tên 100 ký tự được, 101 bị từ chối", !("error" in parse({ name: "a".repeat(100), bio: "" })) && "error" in parse({ name: "a".repeat(101), bio: "" }));
check("bio 1000 ký tự được, 1001 bị từ chối", !("error" in parse({ name: "A", bio: "b".repeat(1000) })) && "error" in parse({ name: "A", bio: "b".repeat(1001) }));

// ── 3 ảnh: image (avatar) / cover / about
const A = "11111111-1111-1111-1111-111111111111", B = "22222222-2222-2222-2222-222222222222";
const key = (id, ext = "webp") => `artists/${id}/${crypto.randomUUID()}.${ext}`;
const img = (i) => parseArtistImages(A, { name: "x", bio: "", ...i });
const [k1, k2, k3] = [key(A), key(A, "png"), key(A, "jpg")];
check("không gửi ảnh nào → không ghi cột nào (giữ nguyên)", JSON.stringify(img({}).value) === "{}");
check("gửi đủ 3 key hợp lệ → ghi đúng 3 cột", JSON.stringify(img({ imageKey: k1, coverKey: k2, aboutKey: k3 }).value) === JSON.stringify({ image_key: k1, cover_key: k2, about_key: k3 }));
check("chỉ gửi cover → chỉ ghi cover_key", JSON.stringify(img({ coverKey: k2 }).value) === JSON.stringify({ cover_key: k2 }));
check("null = gỡ ảnh (nhiều cột cùng null không bị coi là trùng)", JSON.stringify(img({ imageKey: null, coverKey: null, aboutKey: null }).value) === JSON.stringify({ image_key: null, cover_key: null, about_key: null }));
check("key của nghệ sĩ khác bị từ chối (ở cả 3 trường)", ["imageKey", "coverKey", "aboutKey"].every((f) => "error" in img({ [f]: key(B) })));
check("key lạ / path traversal / link ngoài bị từ chối", [`artists/${A}/../x.png`, "https://evil.com/x.png", `covers/playlists/${A}/${crypto.randomUUID()}.png`, "", 5].every((k) => "error" in img({ coverKey: k })));
check("hai ảnh dùng chung một file bị từ chối", "error" in img({ imageKey: k1, aboutKey: k1 }) && "error" in img({ coverKey: k2, aboutKey: k2 }));

const stale = (before, changes) => staleArtistImages(A, before, changes);
check("thay avatar → avatar cũ cần xoá", JSON.stringify(stale({ image_key: k1 }, { image_key: k2 })) === JSON.stringify([k1]));
check("gỡ cover → cover cũ cần xoá", JSON.stringify(stale({ cover_key: k2 }, { cover_key: null })) === JSON.stringify([k2]));
check("không gửi trường → không xoá gì", stale({ image_key: k1, cover_key: k2, about_key: k3 }, {}).length === 0);
check("gửi lại đúng key cũ → không xoá", stale({ image_key: k1 }, { image_key: k1 }).length === 0);
check("đổi 2 ảnh cùng lúc → xoá cả 2 ảnh cũ", stale({ cover_key: k1, about_key: k2 }, { cover_key: key(A), about_key: key(A) }).length === 2);
check("ảnh chuyển sang cột khác (vẫn đang dùng) → giữ, không xoá", stale({ image_key: k1, cover_key: null }, { image_key: null, cover_key: k1 }).length === 0);
check("cột chưa có ảnh (null) → không có gì để xoá", stale({ about_key: null }, { about_key: k1 }).length === 0);
check("ảnh cũ không phải key của hệ thống (link ngoài / của nghệ sĩ khác) → không xoá", stale({ image_key: "https://x.com/a.png", cover_key: key(B) }, { image_key: null, cover_key: null }).length === 0);
const dupe = (before, changes) => hasDuplicateArtistImages(before, changes);
check("trùng với ảnh đang lưu: about trùng cover cũ → bị phát hiện", dupe({ cover_key: k1 }, { about_key: k1 }));
check("không trùng: ảnh khác nhau / đổi chỗ có gỡ ảnh cũ", !dupe({ cover_key: k1, about_key: k2 }, { about_key: k3 }) && !dupe({ cover_key: k1 }, { cover_key: null, about_key: k1 }));
check("không gửi gì + ảnh cũ không trùng → không trùng", !dupe({ image_key: k1, cover_key: k2, about_key: null }, {}));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
