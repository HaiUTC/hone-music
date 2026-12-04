// Chạy: node scripts/test-m4a.mjs (Node >= 22.18)
import { checkFaststart } from "../src/use-cases/m4a.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const box = (type, payload = 0, big = false) => {
  const head = big ? 16 : 8, len = head + payload, b = Buffer.alloc(len);
  if (big) { b.writeUInt32BE(1, 0); b.writeUInt32BE(0, 8); b.writeUInt32BE(len, 12); } else b.writeUInt32BE(len, 0);
  b.write(type, 4, "ascii");
  return b;
};
const run = (...boxes) => { const f = Buffer.concat(boxes); return checkFaststart(async (o, n) => new Uint8Array(f.subarray(o, o + n)), f.length); };

check("ftyp → moov → mdat = fast", (await run(box("ftyp", 12), box("moov", 500), box("mdat", 100000))) === "fast");
check("ftyp → mdat → moov = slow (moov ở cuối)", (await run(box("ftyp", 12), box("mdat", 100000), box("moov", 500))) === "slow");
check("có free / skip / wide giữa ftyp và moov vẫn fast", (await run(box("ftyp", 12), box("free", 40), box("skip", 8), box("moov", 50), box("mdat", 10))) === "fast");
check("atom 64-bit size (mdat lớn) trước moov = slow", (await run(box("ftyp", 12), box("mdat", 5000, true), box("moov", 50))) === "slow");
check("atom 64-bit size đứng trước moov vẫn đi qua được", (await run(box("ftyp", 12), box("free", 100, true), box("moov", 50))) === "fast");
check("không phải mp4 (mp3 / text) = invalid", (await run(Buffer.from("ID3\x04\x00\x00\x00\x00\x00\x00abcdefghijklmnop"))) === "invalid" && (await run(Buffer.from("hello world, this is not an mp4 file"))) === "invalid");
check("file rỗng / quá ngắn = invalid", (await run(Buffer.alloc(0))) === "invalid" && (await run(Buffer.alloc(5))) === "invalid");
check("atom size < 8 (hỏng) = invalid, không lặp vô hạn", (await run(box("ftyp", 12), Buffer.from([0, 0, 0, 4, 102, 114, 101, 101]))) === "invalid");
check("chỉ có ftyp, không có moov / mdat = invalid", (await run(box("ftyp", 12))) === "invalid");
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
