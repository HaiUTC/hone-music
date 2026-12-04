import { discardUpload } from "@/infra/discard-upload";
import { toSquareWebp, toWideWebp, type ImageShape } from "@/infra/image-to-webp";
import { COVER_PICK_MAX_BYTES } from "@/use-cases/cover-image";
import { parseCoverUpload, UPLOAD_CACHE_CONTROL } from "@/use-cases/cover-upload";

/** Đích upload: ảnh bìa playlist, ảnh nghệ sĩ, ảnh bìa bài hát (admin) hoặc ảnh đại diện của chính mình. */
export type ImageTarget = { playlistId: string } | { artistId: string } | { trackId: string } | { avatar: true };

/**
 * Chạy ở trình duyệt: cắt vuông + chuyển WebP (không mã hoá được thì dùng file gốc) → xin URL → PUT lên R2.
 * Trả `key` (lưu vào DB) và `preview` (blob URL để hiện ngay). Lỗi → throw Error với thông báo hiển thị được.
 * `shape`: "square" (mặc định) hoặc "wide" (16:9, cho cover / about của nghệ sĩ).
 * `replacing` = key của ảnh tạm đã upload lần trước (chưa lưu): upload mới xong thì xoá nó khỏi R2.
 */
export async function uploadImage(file: File, target: ImageTarget, replacing?: string | null, shape: ImageShape = "square"): Promise<{ key: string; preview: string }> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  if (file.size > COVER_PICK_MAX_BYTES) throw new Error("Image is too large (max 15 MB)");
  const webp = await (shape === "wide" ? toWideWebp(file) : toSquareWebp(file)).catch(() => { throw new Error("Couldn't read this image"); });
  const body: Blob = webp ?? file;
  const check = parseCoverUpload(body.type, body.size);
  if ("error" in check) throw new Error(check.error);
  const ref = { ...target, ...("trackId" in target && { kind: "cover" }) };
  const r = await fetch("/api/upload-url", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...ref, contentType: body.type, size: body.size }) });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error ?? "Couldn't upload the image");
  const put = await fetch(data.uploadUrl, { method: "PUT", headers: { "content-type": body.type, "cache-control": UPLOAD_CACHE_CONTROL }, body });
  if (!put.ok) throw new Error("Couldn't upload the image");
  discardUpload(ref, replacing);
  return { key: data.key, preview: URL.createObjectURL(body) };
}
