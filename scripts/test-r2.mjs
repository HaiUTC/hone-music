// Kiểm tra R2 thật: presign → PUT → đọc qua URL công khai → CORS → xoá. Chạy: node --env-file=.env.local scripts/test-r2.mjs
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PutObjectCommand } from "@aws-sdk/client-s3";

const { R2_ACCOUNT_ID: acc, R2_ACCESS_KEY_ID: id, R2_SECRET_ACCESS_KEY: secret, R2_BUCKET: Bucket, R2_PUBLIC_URL: pub, NEXT_PUBLIC_SITE_URL: site = "http://localhost:3000" } = process.env;
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
check("đủ biến R2_*", !!(acc && id && secret && Bucket && pub), "thiếu biến");
const r2 = new S3Client({ region: "auto", endpoint: `https://${acc}.r2.cloudflarestorage.com`, credentials: { accessKeyId: id, secretAccessKey: secret } });
const key = `_test/${Date.now()}.txt`;
try {
  const url = await getSignedUrl(r2, new PutObjectCommand({ Bucket, Key: key, ContentType: "text/plain" }), { expiresIn: 60 });
  const put = await fetch(url, { method: "PUT", headers: { "content-type": "text/plain" }, body: "hone-r2-test" });
  check("PUT bằng presigned URL", put.ok, `${put.status} ${(await put.text()).slice(0, 120)}`);
  const got = await fetch(`${pub}/${key}`);
  check("đọc qua R2_PUBLIC_URL", got.ok && (await got.text()) === "hone-r2-test", `${got.status} (bật Public access / custom domain cho bucket?)`);
  const pre = await fetch(url, { method: "OPTIONS", headers: { origin: site, "access-control-request-method": "PUT", "access-control-request-headers": "content-type,cache-control" } });
  const allow = pre.headers.get("access-control-allow-origin");
  check(`CORS cho phép PUT từ ${site} với header content-type + cache-control (giống client upload)`, pre.ok && (allow === site || allow === "*"), `${pre.status} allow-origin=${allow}`);
} catch (e) {
  fails++; console.error("ERROR", e.message);
} finally {
  try { await r2.send(new DeleteObjectCommand({ Bucket, Key: key })); } catch {}
  console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
}
