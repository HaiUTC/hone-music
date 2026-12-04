// Chạy: node scripts/test-featured-cover.mjs (Node >= 22.18)
import { featuredImageKey } from "../src/use-cases/featured-cover.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const pt = (image_key) => [{ tracks: { artists: { image_key } } }];

check("ảnh của nghệ sĩ bài đầu tiên được ưu tiên hơn ảnh bìa riêng của playlist", featuredImageKey({ cover_key: "own.webp", playlist_tracks: pt("artist.webp") }) === "artist.webp");
check("chỉ lấy bài ĐẦU TIÊN (các bài sau bị bỏ qua)", featuredImageKey({ cover_key: null, playlist_tracks: [...pt("first.webp"), ...pt("second.webp")] }) === "first.webp");
check("nghệ sĩ bài đầu chưa có ảnh → ảnh bìa riêng của playlist (không nhảy sang bài khác)", featuredImageKey({ cover_key: "own.webp", playlist_tracks: [...pt(null), ...pt("second.webp")] }) === "own.webp");
check("playlist trống → ảnh bìa riêng; không có gì → null", featuredImageKey({ cover_key: "own.webp", playlist_tracks: [] }) === "own.webp" && featuredImageKey({ cover_key: null, playlist_tracks: [] }) === null && featuredImageKey({ cover_key: null }) === null);
check("bài Suno (không có nghệ sĩ) / bài bị ẩn (tracks null) → ảnh bìa riêng", featuredImageKey({ cover_key: "own.webp", playlist_tracks: [{ tracks: { artists: null } }] }) === "own.webp" && featuredImageKey({ cover_key: "own.webp", playlist_tracks: [{ tracks: null }] }) === "own.webp");
check("chịu được dạng mảng của PostgREST (tracks / artists là mảng 1 phần tử)", featuredImageKey({ cover_key: null, playlist_tracks: [{ tracks: [{ artists: [{ image_key: "arr.webp" }] }] }] }) === "arr.webp");
check("image_key rỗng được coi như không có ảnh", featuredImageKey({ cover_key: "own.webp", playlist_tracks: pt("") }) === "own.webp");
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
