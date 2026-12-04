import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { UPLOAD_CACHE_CONTROL } from "@/use-cases/cover-upload";

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
});
const Bucket = process.env.R2_BUCKET!;

export const r2Configured = () => !!(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET);

/**
 * URL để trình duyệt PUT file lên. Ký sẵn `content-type` + `cache-control` (thiếu / sai → R2 trả 403) nên file luôn được cache lâu dài.
 * Có `contentLength` thì URL chỉ nhận đúng dung lượng đó (chặn upload file to hơn đã khai báo).
 */
export const presignUpload = (key: string, contentType: string, contentLength?: number) =>
  getSignedUrl(r2, new PutObjectCommand({ Bucket, Key: key, ContentType: contentType, ContentLength: contentLength, CacheControl: UPLOAD_CACHE_CONTROL }), {
    expiresIn: 600,
    signableHeaders: new Set(["content-type", "cache-control"]),
  });

/** Xoá file (lỗi thì bỏ qua — file mồ côi chỉ tốn chỗ, không ảnh hưởng chức năng). */
export const deleteObject = (key: string) => r2.send(new DeleteObjectCommand({ Bucket, Key: key })).catch(() => undefined);

export const presignRead = (key: string) =>
  getSignedUrl(r2, new GetObjectCommand({ Bucket, Key: key }), { expiresIn: 3600 });
