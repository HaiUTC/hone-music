import { discardUpload } from "@/infra/discard-upload";
import { toSquareWebp } from "@/infra/image-to-webp";
import { COVER_PICK_MAX_BYTES } from "@/use-cases/cover-image";
import { parseCoverUpload, UPLOAD_CACHE_CONTROL } from "@/use-cases/cover-upload";

/** Đích upload: ảnh bìa playlist, ảnh nghệ sĩ hoặc ảnh bìa bài hát (admin). */
export type ImageTarget = { playlistId: string } | { artistId: string } | { trackId: string };

/**
 * Chạy ở trình duyệt: cắt vuông + chuyển WebP (không mã hoá được thì dùng file gốc) → xin URL → PUT lên R2.
 * Trả `key` (lưu vào DB) và `preview` (blob URL để hiện ngay). Lỗi → throw Error với thông báo hiển thị được.
 * `replacing` = key của ảnh tạm đã upload lần trước (chưa lưu): upload mới xong thì xoá nó khỏi R2.
 */
export async function uploadImage(file: File, target: ImageTarget, replacing?: string | null): Promise<{ key: string; preview: string }> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  if (file.size > COVER_PICK_MAX_BYTES) throw new Error("Image is too large (max 15 MB)");
  const webp = await toSquareWebp(file).catch(() => { throw new Error("Couldn't read this image"); });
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
