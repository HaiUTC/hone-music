// Chạy: node scripts/test-mp3.mjs (Node >= 22.18)
import { checkMp3Tag, formatBytes, id3TagSize, MP3_MAX_ID3_BYTES } from "../src/use-cases/mp3.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
/** Header ID3v2: "ID3" + version + revision + flags + 4 byte size (syncsafe). */
const syncsafe = (n) => [(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f];
const head = (size, { ver = 3, flags = 0 } = {}) => new Uint8Array([0x49, 0x44, 0x33, ver, 0, flags, ...syncsafe(size)]);

check("không có thẻ (khung mp3 trần / dữ liệu lạ) → 0", id3TagSize(new Uint8Array([0xff, 0xfb, 0x90, 0x00, 0, 0, 0, 0, 0, 0])) === 0 && id3TagSize(new Uint8Array(3)) === 0 && id3TagSize(new Uint8Array(0)) === 0);
check("thẻ 1000 byte → tổng 1010 (cộng header 10 byte)", id3TagSize(head(1000)) === 1010);
check("syncsafe đọc đúng với số lớn (3 MB)", id3TagSize(head(3 * 1024 * 1024)) === 3 * 1024 * 1024 + 10);
check("v2.4 có cờ footer → +10 byte; v2.3 cùng cờ thì không", id3TagSize(head(100, { ver: 4, flags: 0x10 })) === 120 && id3TagSize(head(100, { ver: 3, flags: 0x10 })) === 110);
check("phiên bản lạ (v1 / v5) hoặc size không syncsafe → coi như không có thẻ", id3TagSize(head(100, { ver: 5 })) === 0 && id3TagSize(head(100, { ver: 1 })) === 0 && id3TagSize(new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0x80, 0, 0, 0])) === 0);
check("thẻ nhỏ / đúng giới hạn → cho qua", checkMp3Tag(head(50 * 1024)) === null && checkMp3Tag(head(MP3_MAX_ID3_BYTES - 10)) === null && checkMp3Tag(new Uint8Array([0xff, 0xfb, 0, 0, 0, 0, 0, 0, 0, 0])) === null);
const big = checkMp3Tag(head(2.4 * 1024 * 1024));
check("thẻ > 512 KB → báo lỗi kèm kích thước + hướng dẫn gỡ ảnh bìa", typeof big === "string" && big.includes("2.4 MB") && big.includes("cover art") && big.includes("512 KB"), big);
check("vượt giới hạn 1 byte → bị từ chối", checkMp3Tag(head(MP3_MAX_ID3_BYTES - 9)) !== null);
check("formatBytes: KB dưới 1 MB, MB một chữ số thập phân", formatBytes(512 * 1024) === "512 KB" && formatBytes(1536 * 1024) === "1.5 MB");
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
