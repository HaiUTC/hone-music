// Tìm (và xoá nếu bạn bảo) file ảnh mồ côi trên R2: đã upload nhưng không còn dòng DB nào trỏ tới
// (vd. đóng modal sửa playlist sau khi upload ảnh mà không bấm Save).
// Chạy:  node --env-file=.env.local scripts/clean-orphan-uploads.mjs            → chỉ LIỆT KÊ (mặc định, không xoá gì)
//        node --env-file=.env.local scripts/clean-orphan-uploads.mjs --delete   → xoá các file mồ côi liệt kê ở trên
//        --min-age-hours=N  chỉ xét file cũ hơn N giờ (mặc định 24: tránh xoá file của người đang upload dở)
// Chỉ quét ảnh người dùng upload (covers/playlists/, artists/, avatars/). KHÔNG đụng nhạc (tracks/, premium/) hay thứ gì khác.
import { DeleteObjectsCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { createClient } from "@supabase/supabase-js";

const del = process.argv.includes("--delete");
const minAge = Number((process.argv.find((a) => a.startsWith("--min-age-hours=")) ?? "").split("=")[1] ?? 24);
if (!Number.isFinite(minAge) || minAge < 1) { console.error("--min-age-hours phải là số ≥ 1"); process.exit(2); }
const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
if (!(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET)) { console.error("Thiếu biến R2_* trong .env.local"); process.exit(2); }
const r2 = new S3Client({ region: "auto", endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const PREFIXES = ["covers/playlists/", "artists/", "avatars/"];
const SOURCES = [["playlists", "cover_key"], ["artists", "image_key"], ["artists", "cover_key"], ["artists", "about_key"], ["profiles", "avatar_key"]];

// 1) mọi key còn được DB dùng (đọc phân trang; lỗi đọc → dừng, KHÔNG đoán: thiếu một nguồn là xoá nhầm file đang dùng)
const used = new Set();
for (const [table, col] of SOURCES) {
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(col).range(from, from + 999);
    if (error) { console.error(`Không đọc được ${table}.${col}: ${error.message} — dừng, không xoá gì.`); process.exit(1); }
    for (const r of data) if (r[col]) used.add(r[col]);
    if (data.length < 1000) break;
  }
}

// 2) mọi file trong các prefix ảnh
const cutoff = Date.now() - minAge * 3_600_000;
const orphans = [];
let scanned = 0, young = 0;
for (const Prefix of PREFIXES) {
  let ContinuationToken;
  do {
    const r = await r2.send(new ListObjectsV2Command({ Bucket: R2_BUCKET, Prefix, ContinuationToken }));
    for (const o of r.Contents ?? []) {
      scanned++;
      if (used.has(o.Key)) continue;
      if (!o.LastModified || o.LastModified.getTime() > cutoff) { young++; continue; }
      orphans.push({ key: o.Key, size: o.Size ?? 0, at: o.LastModified });
    }
    ContinuationToken = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (ContinuationToken);
}

const mb = (n) => (n / 1_048_576).toFixed(2);
console.log(`Đã quét ${scanned} file ảnh, ${used.size} key đang được DB dùng.`);
console.log(`Mồ côi (cũ hơn ${minAge} giờ): ${orphans.length} file, ${mb(orphans.reduce((s, o) => s + o.size, 0))} MB. Chưa đủ ${minAge} giờ (bỏ qua): ${young}.`);
for (const o of orphans.slice(0, 50)) console.log(`  ${o.key}  ${mb(o.size)} MB  ${o.at.toISOString()}`);
if (orphans.length > 50) console.log(`  … và ${orphans.length - 50} file nữa`);

if (!del) { console.log(orphans.length ? "\n(Chỉ liệt kê. Thêm --delete để xoá.)" : ""); process.exit(0); }
let removed = 0;
for (let i = 0; i < orphans.length; i += 1000) {
  const batch = orphans.slice(i, i + 1000);
  const r = await r2.send(new DeleteObjectsCommand({ Bucket: R2_BUCKET, Delete: { Objects: batch.map((o) => ({ Key: o.key })), Quiet: true } }));
  if (r.Errors?.length) { console.error("Xoá lỗi:", r.Errors.map((e) => `${e.Key}: ${e.Message}`).join("; ")); process.exit(1); }
  removed += batch.length;
}
console.log(`Đã xoá ${removed} file.`);
