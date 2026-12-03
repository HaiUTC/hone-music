/** Cắt vuông ở giữa rồi thu nhỏ: ảnh bìa chỉ hiển thị tối đa ~232px (≈460px màn retina) nên 800px là dư. Không phóng to ảnh nhỏ. */
export const COVER_PIXELS = 800;
export const COVER_WEBP_QUALITY = 0.85;
/** Giới hạn ảnh gốc người dùng chọn (ảnh sau khi chuyển WebP nhỏ hơn nhiều, server giới hạn 5 MB). */
export const COVER_PICK_MAX_BYTES = 15 * 1024 * 1024;

export function squareCrop(width: number, height: number, max = COVER_PIXELS) {
  const side = Math.min(width, height);
  return { sx: Math.floor((width - side) / 2), sy: Math.floor((height - side) / 2), side, out: Math.min(side, max) };
}
