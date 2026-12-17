import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { UPLOAD_CACHE_CONTROL } from "@/use-cases/cover-upload";
import { isPremiumKey } from "@/use-cases/track-key-access";

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
});
const Bucket = process.env.R2_BUCKET!;
// Bucket PRIVATE chứa nhạc Premium (chỉ Cloudflare Worker `hone-stream` đọc được). Cùng tài khoản + cùng token R2 với bucket public.
const PremiumBucket = process.env.R2_PREMIUM_BUCKET;

export const r2Configured = () => !!(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET);

/** Đã cấu hình bucket Premium chưa. Chưa → từ chối tạo / chuyển bài Premium, TUYỆT ĐỐI không rơi về bucket public. */
export const premiumConfigured = () => r2Configured() && !!PremiumBucket;

/** Key bắt đầu `premium/` → bucket private; còn lại → bucket public. Premium mà chưa cấu hình thì ném lỗi (không đoán sang bucket khác). */
const bucketFor = (key: string): string => {
  if (!isPremiumKey(key)) return Bucket;
  if (!PremiumBucket) throw new Error("Premium storage isn't set up");
  return PremiumBucket;
};

/**
 * URL để trình duyệt PUT file lên. Ký sẵn `content-type` + `cache-control` (thiếu / sai → R2 trả 403) nên file luôn được cache lâu dài.
 * Có `contentLength` thì URL chỉ nhận đúng dung lượng đó (chặn upload file to hơn đã khai báo).
 */
export const presignUpload = (key: string, contentType: string, contentLength?: number) =>
  getSignedUrl(r2, new PutObjectCommand({ Bucket: bucketFor(key), Key: key, ContentType: contentType, ContentLength: contentLength, CacheControl: UPLOAD_CACHE_CONTROL }), {
    expiresIn: 600,
    signableHeaders: new Set(["content-type", "cache-control"]),
  });

/** Ghi file từ SERVER (vd. nhạc AI tải từ kie.ai về). Cùng Cache-Control như upload của trình duyệt: key chứa uuid nên cache vĩnh viễn được. Lỗi thì ném ra. */
export const putObject = async (key: string, body: Uint8Array, contentType: string) => {
  await r2.send(new PutObjectCommand({ Bucket: bucketFor(key), Key: key, Body: body, ContentType: contentType, CacheControl: UPLOAD_CACHE_CONTROL }));
};

/** Xoá file (lỗi thì bỏ qua — file mồ côi chỉ tốn chỗ, không ảnh hưởng chức năng). */
export const deleteObject = async (key: string) => {
  try { await r2.send(new DeleteObjectCommand({ Bucket: bucketFor(key), Key: key })); } catch { /* bỏ qua: file mồ côi chỉ tốn chỗ */ }
};

/** Sao chép file (xuyên bucket public ↔ private, cùng tài khoản). Giữ nguyên content-type / cache-control. Lỗi thì ném ra: người gọi KHÔNG được đổi DB. */
export const copyObject = async (fromKey: string, toKey: string) => {
  await r2.send(new CopyObjectCommand({ Bucket: bucketFor(toKey), Key: toKey, CopySource: `${bucketFor(fromKey)}/${encodeURI(fromKey)}` }));
};

/** Link đọc tạm (1 giờ) của một file ở bucket public HOẶC premium — để nhà cung cấp nhạc AI tải bài nguồn khi cover. */
export const presignSource = (key: string) => getSignedUrl(r2, new GetObjectCommand({ Bucket: bucketFor(key), Key: key }), { expiresIn: 3600 });

export const presignRead = (key: string) =>
  getSignedUrl(r2, new GetObjectCommand({ Bucket, Key: key }), { expiresIn: 3600 });
