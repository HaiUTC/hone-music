// Chạy: node scripts/test-stream-token.mjs (Node >= 22.18). Thuần logic, không mạng.
import { createHmac } from "node:crypto";
import { STREAM_TOKEN_TTL_SECONDS, buildStreamUrl, createStreamToken, isValidSigningSecret, signStreamToken, verifyStreamToken } from "../src/use-cases/stream-token.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const throws = async (f) => { try { await f(); return false; } catch { return true; } };

const secret = "k".repeat(40);
const other = "z".repeat(40);
const id = "11111111-1111-4111-8111-111111111111";
const key = `premium/tracks/${id}/22222222-2222-4222-8222-222222222222.mp3`;
const now = 1_800_000_000;

const sig = await signStreamToken(secret, key, now + 100);
check("chữ ký base64url 43 ký tự (SHA-256), không có + / =", /^[A-Za-z0-9_-]{43}$/.test(sig), sig);
check("khớp HMAC-SHA256(secret, 'key|exp') tính bằng node:crypto (Worker và app cùng định dạng)",
  sig === createHmac("sha256", secret).update(`${key}|${now + 100}`).digest("base64url"));
check("ký 2 lần cùng input → cùng chữ ký", sig === (await signStreamToken(secret, key, now + 100)));
check("TTL = 4 giờ", STREAM_TOKEN_TTL_SECONDS === 14400);

check("hợp lệ: đúng secret / key / exp / sig, chưa hết hạn", await verifyStreamToken(secret, key, String(now + 100), sig, now));
check("exp truyền dạng số cũng được", await verifyStreamToken(secret, key, now + 100, sig, now));
check("còn 1 giây vẫn hợp lệ", await verifyStreamToken(secret, key, String(now + 100), sig, now + 99));
check("đúng thời điểm exp → hết hạn", !(await verifyStreamToken(secret, key, String(now + 100), sig, now + 100)));
check("quá hạn → từ chối", !(await verifyStreamToken(secret, key, String(now + 100), sig, now + 5000)));
check("sai secret → từ chối", !(await verifyStreamToken(other, key, String(now + 100), sig, now)));
check("sig của key khác → từ chối", !(await verifyStreamToken(secret, key.replace("mp3", "m4a"), String(now + 100), sig, now)));
check("sửa exp (kéo dài hạn) → từ chối", !(await verifyStreamToken(secret, key, String(now + 99999), sig, now)));
check("sửa 1 ký tự của sig → từ chối", !(await verifyStreamToken(secret, key, String(now + 100), (sig[0] === "A" ? "B" : "A") + sig.slice(1), now)));
// ký tự cuối của chuỗi 43 ký tự chỉ mang 4 bit; biến thể khác bit thừa phải bị từ chối
const alt = sig.slice(0, -1) + (sig.at(-1) === "A" ? "B" : "A");
check("sig không chuẩn (bit thừa cuối) → từ chối", !(await verifyStreamToken(secret, key, String(now + 100), alt, now)));

const bad = [undefined, null, "", " ", "abc", sig + "A", sig.slice(0, -1), "!".repeat(43), sig.replace(/./, "é"), "A".repeat(500), 5, {}, []];
check("sig rác (rỗng / sai độ dài / sai ký tự / sai kiểu / quá dài) → false, không throw", (await Promise.all(bad.map((s) => verifyStreamToken(secret, key, String(now + 100), s, now)))).every((r) => r === false));
const badExp = [undefined, null, "", "abc", "-1", "0", "007", "1e9", "1.5", " 5", String(now + 100) + "x", "9".repeat(20), NaN, Infinity, 1.5, {}];
check("exp rác (thiếu / không phải số nguyên dương chuẩn) → false, không throw", (await Promise.all(badExp.map((e) => verifyStreamToken(secret, key, e, sig, now)))).every((r) => r === false));
check("key rỗng / không phải chuỗi → false", !(await verifyStreamToken(secret, "", String(now + 100), sig, now)) && !(await verifyStreamToken(secret, undefined, String(now + 100), sig, now)));

// secret yếu / thiếu: không ký, không xác minh (tránh ký bằng khoá rỗng)
check("isValidSigningSecret: ≥ 32 ký tự mới hợp lệ", isValidSigningSecret("a".repeat(32)) && !isValidSigningSecret("a".repeat(31)) && !isValidSigningSecret("") && !isValidSigningSecret(undefined) && !isValidSigningSecret(123));
check("ký bằng secret rỗng / ngắn → throw", (await throws(() => signStreamToken("", key, now + 1))) && (await throws(() => signStreamToken("short", key, now + 1))));
check("ký với exp không hợp lệ → throw", (await throws(() => signStreamToken(secret, key, 0))) && (await throws(() => signStreamToken(secret, key, 1.5))) && (await throws(() => signStreamToken(secret, key, NaN))));
check("verify với secret rỗng / ngắn → false", !(await verifyStreamToken("", key, String(now + 100), sig, now)) && !(await verifyStreamToken("short", key, String(now + 100), sig, now)));
// chữ ký tạo bằng khoá yếu bên ngoài cũng không được chấp nhận
const weakSig = createHmac("sha256", "").update(`${key}|${now + 100}`).digest("base64url");
check("chữ ký làm bằng khoá rỗng không qua được", !(await verifyStreamToken(secret, key, String(now + 100), weakSig, now)));

// createStreamToken
const t = await createStreamToken(secret, key, now);
check("createStreamToken: exp = now + 4h, verify được", t.exp === now + 14400 && (await verifyStreamToken(secret, key, t.exp, t.sig, now)));
check("createStreamToken: hết hạn sau 4h", !(await verifyStreamToken(secret, key, t.exp, t.sig, now + 14400)));
check("createStreamToken: now có phần lẻ → làm tròn xuống", (await createStreamToken(secret, key, now + 0.9)).exp === now + 14400);
check("createStreamToken: TTL tuỳ chỉnh", (await createStreamToken(secret, key, now, 60)).exp === now + 60);

// URL
const base = "https://stream-music.honetrade.com";
const u = new URL(buildStreamUrl(base + "/", key, t.exp, t.sig));
check("buildStreamUrl: host, path = key, ?e&s (bỏ dấu / thừa của base)", u.origin === base && u.pathname === `/${key}` && u.searchParams.get("e") === String(t.exp) && u.searchParams.get("s") === t.sig);
check("buildStreamUrl → parse lại → verify OK (vòng khứ hồi)", await verifyStreamToken(secret, decodeURIComponent(u.pathname.slice(1)), u.searchParams.get("e"), u.searchParams.get("s"), now));
check("buildStreamUrl: encode ký tự lạ trong key", buildStreamUrl(base, "a b/c?d", 5, "x").startsWith(`${base}/a%20b/c%3Fd?e=5`));

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
