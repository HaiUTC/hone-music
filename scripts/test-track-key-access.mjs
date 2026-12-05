// Chạy: node scripts/test-track-key-access.mjs (Node >= 22.18). Thuần logic, không mạng.
import { PREMIUM_STREAM_KEY_RE, accessKeyError, accessOfKey, audioKeyPrefix, isPremiumKey, keyMatchesAccess, parseAccess, planAccessChange, trackKeyPrefixes } from "../src/use-cases/track-key-access.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const id = "11111111-1111-4111-8111-111111111111", other = "33333333-3333-4333-8333-333333333333";
const file = () => `${crypto.randomUUID()}.mp3`;
const free = `tracks/${id}/${file()}`, prem = `premium/tracks/${id}/${file()}`;

check("parseAccess: chỉ 'free' | 'premium'", parseAccess("free") === "free" && parseAccess("premium") === "premium" && [null, undefined, "", "Premium", "paid", 1].every((v) => parseAccess(v) === null));
check("audioKeyPrefix / trackKeyPrefixes", audioKeyPrefix(id, "free") === `tracks/${id}/` && audioKeyPrefix(id, "premium") === `premium/tracks/${id}/` && trackKeyPrefixes(id).length === 2);
check("isPremiumKey / accessOfKey nhìn theo tiền tố", isPremiumKey(prem) && !isPremiumKey(free) && accessOfKey(prem) === "premium" && accessOfKey(free) === "free" && accessOfKey("https://x/y.mp3") === "free" && accessOfKey(null) === "free");

// khớp đúng
check("free key + access free → hợp lệ (mp3 và m4a)", keyMatchesAccess(id, free, "free") && keyMatchesAccess(id, `tracks/${id}/${crypto.randomUUID()}.m4a`, "free"));
check("premium key + access premium → hợp lệ (mp3 và m4a)", keyMatchesAccess(id, prem, "premium") && keyMatchesAccess(id, `premium/tracks/${id}/${crypto.randomUUID()}.m4a`, "premium"));

// khai gian
check("xin key free rồi lưu premium → từ chối", !keyMatchesAccess(id, free, "premium"));
check("key premium nhưng lưu free → từ chối", !keyMatchesAccess(id, prem, "free"));
check("key premium của bài khác → từ chối", !keyMatchesAccess(other, prem, "premium") && !keyMatchesAccess(other, free, "free"));
check("link ngoài không thể là premium (hay free do upload)", !keyMatchesAccess(id, "https://www.soundhelix.com/x.mp3", "premium") && !keyMatchesAccess(id, "https://www.soundhelix.com/x.mp3", "free"));
const forged = [
  `premium/tracks/${id}/../${other}/${file()}`, `premium/tracks/${id}/x/${file()}`, `premium/tracks/${id}/${file()}/`, `premium/tracks/${id}/${file()}\n`,
  `premium/tracks/${id}/${crypto.randomUUID()}.exe`, `premium/tracks/${id}/${crypto.randomUUID()}.MP3`, `premium/tracks/${id}/abc.mp3`, `premium/tracks/${id}/${crypto.randomUUID().toUpperCase()}.mp3`,
  `premium/tracks/${id}/${file()}`.replace("premium/", "premium//"), ` premium/tracks/${id}/${file()}`, `/premium/tracks/${id}/${file()}`, `premium/tracks/${id}`, `premium/tracks/${id}/`,
  `premiumX/tracks/${id}/${file()}`, `premium/tracks/${id}x/${file()}`, "", null, undefined, 5, {},
];
check("key giả / traversal / đoạn thừa / đuôi sai / chữ hoa / không phải chuỗi → từ chối", forged.every((k) => !keyMatchesAccess(id, k, "premium")), forged.find((k) => keyMatchesAccess(id, k, "premium")));
check("access không hợp lệ → từ chối", [undefined, null, "", "Premium", "paid"].every((a) => !keyMatchesAccess(id, prem, a) && !keyMatchesAccess(id, free, a)));
check("trackId rỗng / không phải chuỗi → từ chối", !keyMatchesAccess("", prem, "premium") && !keyMatchesAccess(undefined, prem, "premium"));

// thông báo lỗi
check("accessKeyError: hợp lệ → null, lệch → 'Invalid audio file', access lạ → 'Invalid access'",
  accessKeyError(id, prem, "premium") === null && accessKeyError(id, free, "free") === null && accessKeyError(id, free, "premium") === "Invalid audio file" && accessKeyError(id, prem, "nope") === "Invalid access");

// regex của Worker
check("PREMIUM_STREAM_KEY_RE: chấp nhận key premium của bất kỳ bài nào", PREMIUM_STREAM_KEY_RE.test(prem) && PREMIUM_STREAM_KEY_RE.test(`premium/tracks/${other}/${file()}`));
check("PREMIUM_STREAM_KEY_RE: từ chối key free, traversal, đuôi lạ, đoạn thừa", ![free, ...forged.filter((k) => typeof k === "string" && !k.includes("\n") && k.startsWith("premium/tracks/") && k.includes("../")), `tracks/${id}/${file()}`, `premium/tracks/${id}/${file()}/x`, `premium/tracks/${id}/${crypto.randomUUID()}.jpg`, `premium/tracks/${id}/${file()}\n`].some((k) => PREMIUM_STREAM_KEY_RE.test(k)));
check("mọi key keyMatchesAccess(premium) đều qua regex của Worker (hai phía không lệch)", Array.from({ length: 50 }, () => `premium/tracks/${crypto.randomUUID()}/`).every((p) => { const k = `${p}${file()}`; const tid = p.split("/")[2]; return keyMatchesAccess(tid, k, "premium") && PREMIUM_STREAM_KEY_RE.test(k); }));


// ── planAccessChange: copy → đổi DB → xoá cũ
let pl = planAccessChange(id, free, "free", "premium");
check("free → premium: toKey ở premium/tracks/<id>/ GIỮ NGUYÊN tên file, fromKey là key cũ", pl.fromKey === free && pl.toKey === `premium/tracks/${id}/${free.split("/").pop()}` && keyMatchesAccess(id, pl.toKey, "premium"));
pl = planAccessChange(id, prem, "premium", "free");
check("premium → free: toKey ở tracks/<id>/, hợp lệ với access free", pl.fromKey === prem && pl.toKey === `tracks/${id}/${prem.split("/").pop()}` && keyMatchesAccess(id, pl.toKey, "free"));
check("m4a giữ nguyên đuôi", planAccessChange(id, `tracks/${id}/${crypto.randomUUID()}.m4a`, "free", "premium").toKey.endsWith(".m4a"));
check("access đã đúng → noop (không copy, không đổi DB)", planAccessChange(id, free, "free", "free").noop === true && planAccessChange(id, prem, "premium", "premium").noop === true);
check("link ngoài (SoundHelix…) không đổi được access", ["free", "premium"].every((t) => "error" in planAccessChange(id, "https://www.soundhelix.com/x.mp3", t === "free" ? "premium" : "free", t)));
check("DB nói free mà key nằm thư mục premium (dữ liệu lệch) → từ chối, không đoán", "error" in planAccessChange(id, prem, "free", "premium") && "error" in planAccessChange(id, free, "premium", "free"));
check("key bài khác / không có key → từ chối", "error" in planAccessChange(id, `tracks/${other}/${file()}`, "free", "premium") && "error" in planAccessChange(id, null, "free", "premium") && "error" in planAccessChange(id, undefined, "free", "premium"));
check("access đích / hiện tại không hợp lệ → từ chối", ["", "paid", null, undefined].every((a) => "error" in planAccessChange(id, free, "free", a) && "error" in planAccessChange(id, free, a, "premium")));
check("toKey luôn qua đúng bộ lọc của Worker khi đích là premium (hai phía không lệch)", Array.from({ length: 30 }, () => planAccessChange(id, `tracks/${id}/${file()}`, "free", "premium")).every((x) => PREMIUM_STREAM_KEY_RE.test(x.toKey)));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
