/** Cắt vuông ở giữa rồi thu nhỏ: ảnh bìa chỉ hiển thị tối đa ~232px (≈460px màn retina) nên 800px là dư. Không phóng to ảnh nhỏ. */
export const COVER_PIXELS = 800;
export const COVER_WEBP_QUALITY = 0.85;
/** Giới hạn ảnh gốc người dùng chọn (ảnh sau khi chuyển WebP nhỏ hơn nhiều, server giới hạn 5 MB). */
export const COVER_PICK_MAX_BYTES = 15 * 1024 * 1024;

export function squareCrop(width: number, height: number, max = COVER_PIXELS) {
  const side = Math.min(width, height);
  return { sx: Math.floor((width - side) / 2), sy: Math.floor((height - side) / 2), side, out: Math.min(side, max) };
}

/** Ảnh banner (cover / about của nghệ sĩ): tỉ lệ 16:9, tối đa 1600px chiều ngang (hiển thị rộng nhất ≈ 1000px, dư cho màn retina). */
export const WIDE_PIXELS = 1600;

/** Cắt 16:9 ở giữa rồi thu nhỏ; không phóng to ảnh nhỏ. */
export function wideCrop(width: number, height: number, max = WIDE_PIXELS) {
  // phép nhân trước rồi mới chia (số nguyên): 1080 × 16 / 9 = 1920 đúng, không bị 1919.999… của số thực
  const w = Math.min(width, Math.floor((height * 16) / 9)), h = Math.min(height, Math.floor((width * 9) / 16));
  const outW = Math.min(w, max);
  return { sx: Math.floor((width - w) / 2), sy: Math.floor((height - h) / 2), w, h, outW, outH: Math.round((outW * 9) / 16) };
}
