import { COVER_PIXELS, COVER_WEBP_QUALITY, squareCrop, wideCrop } from "@/use-cases/cover-image";

export type ImageShape = "square" | "wide";

/**
 * Chạy ở trình duyệt: đọc ảnh (JPG/PNG/GIF/WebP/AVIF…, tự xoay theo EXIF), cắt vuông giữa, thu nhỏ rồi mã hoá WebP.
 * Trả null nếu trình duyệt không mã hoá được WebP (vd. Safari cũ) — khi đó nơi gọi tự dùng file gốc.
 */
export async function toSquareWebp(file: File, max = COVER_PIXELS, quality = COVER_WEBP_QUALITY): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file);
  try {
    const { sx, sy, side, out } = squareCrop(bitmap.width, bitmap.height, max);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = out;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, out, out);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/webp", quality));
    return blob?.type === "image/webp" ? blob : null;
  } finally {
    bitmap.close();
  }
}

/** Như `toSquareWebp` nhưng cắt 16:9 (ảnh cover / about của nghệ sĩ). */
export async function toWideWebp(file: File, quality = COVER_WEBP_QUALITY): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file);
  try {
    const { sx, sy, w, h, outW, outH } = wideCrop(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, sx, sy, w, h, 0, 0, outW, outH);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/webp", quality));
    return blob?.type === "image/webp" ? blob : null;
  } finally {
    bitmap.close();
  }
}
