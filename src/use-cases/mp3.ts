/**
 * Thẻ ID3v2 nằm ở ĐẦU file mp3 (tên, nghệ sĩ, ảnh bìa nhúng…). Trình duyệt phải đọc qua hết thẻ mới tới âm thanh,
 * nên thẻ nặng (thường do ảnh bìa nhúng vài MB) làm bài bắt đầu phát chậm khi stream.
 */
export const MP3_MAX_ID3_BYTES = 512 * 1024;

/** Tổng số byte của thẻ ID3v2 ở đầu file (gồm header 10 byte, và footer 10 byte nếu có); 0 nếu file không có thẻ. Đọc từ 10 byte đầu. */
export function id3TagSize(head: Uint8Array): number {
  if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return 0; // "ID3"
  if (head[3] < 2 || head[3] > 4 || head[4] === 0xff) return 0; // phiên bản 2.2 – 2.4
  const size = head.slice(6, 10);
  if (size.some((b) => b & 0x80)) return 0; // kích thước "syncsafe": mỗi byte chỉ dùng 7 bit
  const footer = head[3] === 4 && (head[5] & 0x10) ? 10 : 0;
  return 10 + ((size[0] << 21) | (size[1] << 14) | (size[2] << 7) | size[3]) + footer;
}

export const formatBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

/** null = ổn; chuỗi = thông báo lỗi hiển thị cho admin. */
export function checkMp3Tag(head: Uint8Array): string | null {
  const size = id3TagSize(head);
  return size > MP3_MAX_ID3_BYTES
    ? `This MP3 has ${formatBytes(size)} of embedded tags (usually cover art) that delays playback. Remove the artwork or re-export it without tags (max ${formatBytes(MP3_MAX_ID3_BYTES)}) and try again`
    : null;
}
