/**
 * m4a/mp4 phải "faststart" (atom `moov` nằm trước `mdat`) thì trình duyệt mới phát được ngay khi stream; nếu `moov` ở cuối file
 * thì phải tải gần hết file mới nghe được. Duyệt các atom ở đầu file (mỗi atom: 4 byte size + 4 byte loại), chỉ đọc 16 byte mỗi atom.
 * - "fast": moov trước mdat · "slow": mdat trước moov · "invalid": không phải mp4 (atom đầu không phải ftyp) hoặc hỏng.
 */
export type Reader = (offset: number, length: number) => Promise<Uint8Array>;

export async function checkFaststart(read: Reader, size: number): Promise<"fast" | "slow" | "invalid"> {
  let offset = 0;
  for (let i = 0; i < 64 && offset + 8 <= size; i++) {
    const b = await read(offset, 16);
    if (b.length < 8) return "invalid";
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const type = String.fromCharCode(b[4], b[5], b[6], b[7]);
    if (i === 0 && type !== "ftyp") return "invalid";
    if (type === "moov") return "fast";
    if (type === "mdat") return "slow";
    let len = v.getUint32(0);
    if (len === 1) { if (b.length < 16) return "invalid"; len = v.getUint32(8) * 2 ** 32 + v.getUint32(12); } // size 64-bit
    else if (len === 0) return "invalid"; // "đến hết file" chỉ hợp lệ cho atom cuối (thường mdat) → đã xử lý ở trên
    if (len < 8) return "invalid";
    offset += len;
  }
  return "invalid";
}
