/**
 * Token phát nhạc Premium: HMAC-SHA256(STREAM_SIGNING_KEY, "<key>|<exp>") mã hoá base64url.
 * Chỉ dùng Web Crypto + btoa/atob (không import gì) nên chạy được ở Node (route /api/stream/[id]) lẫn Cloudflare Worker — một nguồn sự thật cho cả hai phía.
 */

/** Hạn của token (giây): đủ dài để nghe hết vài bài + seek, ngắn để link bị chia sẻ nhanh chết. */
export const STREAM_TOKEN_TTL_SECONDS = 4 * 3600;
/** Tên tham số trên URL Worker: `?e=<exp>&s=<sig>`. */
export const STREAM_EXP_PARAM = "e";
export const STREAM_SIG_PARAM = "s";
/** Chuỗi bí mật ngắn hơn mức này coi như chưa cấu hình (plan: ≥ 32 byte ngẫu nhiên). */
export const STREAM_SECRET_MIN_LENGTH = 32;

const enc = new TextEncoder();
const SIG_BYTES = 32; // SHA-256
const EXP_RE = /^[1-9][0-9]{0,11}$/; // số nguyên dương dạng chuẩn (không "007", "1e9", "-1")
const B64URL_RE = /^[A-Za-z0-9_-]+$/;

export const isValidSigningSecret = (secret: unknown): secret is string => typeof secret === "string" && secret.length >= STREAM_SECRET_MIN_LENGTH;

const toB64Url = (bytes: Uint8Array) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** base64url → bytes; sai ký tự / độ dài → null. */
const fromB64Url = (s: string): Uint8Array<ArrayBuffer> | null => {
  if (!B64URL_RE.test(s) || s.length % 4 === 1) return null;
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
};

const hmacKey = (secret: string, usage: "sign" | "verify") =>
  crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);

const payload = (key: string, exp: number | string) => enc.encode(`${key}|${exp}`);

/** Chữ ký (base64url, 43 ký tự) cho đúng cặp (key, exp). Secret không hợp lệ → throw (đừng ký bằng khoá yếu / rỗng). */
export async function signStreamToken(secret: string, key: string, exp: number): Promise<string> {
  if (!isValidSigningSecret(secret)) throw new Error("STREAM_SIGNING_KEY is missing or too short");
  if (!Number.isSafeInteger(exp) || !EXP_RE.test(String(exp))) throw new Error("Invalid token expiry");
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret, "sign"), payload(key, exp));
  return toB64Url(new Uint8Array(sig));
}

/** Tạo `exp` (giây epoch) + chữ ký; `nowSeconds` truyền vào để test được. */
export async function createStreamToken(secret: string, key: string, nowSeconds: number, ttlSeconds = STREAM_TOKEN_TTL_SECONDS) {
  const exp = Math.floor(nowSeconds) + ttlSeconds;
  return { exp, sig: await signStreamToken(secret, key, exp) };
}

/**
 * Hợp lệ khi: định dạng đúng, chưa hết hạn (exp > now) và chữ ký khớp đúng key này.
 * So khớp bằng crypto.subtle.verify (hằng thời gian); không bao giờ throw — input rác chỉ trả false.
 */
export async function verifyStreamToken(secret: unknown, key: unknown, exp: unknown, sig: unknown, nowSeconds: number): Promise<boolean> {
  if (!isValidSigningSecret(secret) || typeof key !== "string" || !key) return false;
  const expStr = typeof exp === "number" ? String(exp) : exp;
  if (typeof expStr !== "string" || !EXP_RE.test(expStr)) return false;
  if (!(Number(expStr) > nowSeconds)) return false;
  if (typeof sig !== "string" || sig.length > 64) return false;
  const bytes = fromB64Url(sig);
  // chặn biến thể base64url không chuẩn (bit thừa cuối) cùng giải mã ra một chữ ký
  if (!bytes || bytes.length !== SIG_BYTES || toB64Url(bytes) !== sig) return false;
  try {
    return await crypto.subtle.verify("HMAC", await hmacKey(secret, "verify"), bytes, payload(key, expStr));
  } catch {
    return false;
  }
}

/** URL Worker: `<base>/<key>?e=<exp>&s=<sig>` (key giữ dấu `/`, mỗi đoạn được encode). */
export const buildStreamUrl = (base: string, key: string, exp: number, sig: string) =>
  `${base.replace(/\/+$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}?${STREAM_EXP_PARAM}=${exp}&${STREAM_SIG_PARAM}=${sig}`;
