import { COVER_PIXELS, COVER_WEBP_QUALITY, squareCrop } from "@/use-cases/cover-image";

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
