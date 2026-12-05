// Chạy: node scripts/test-authorize-stream.mjs (Node >= 22.18). Thuần logic, không mạng.
import { authorizeStream } from "../src/use-cases/authorize-stream.ts";
import { keyMatchesAccess } from "../src/use-cases/track-key-access.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const id = "11111111-1111-4111-8111-111111111111", other = "33333333-3333-4333-8333-333333333333";
const user = { id: "u1" };
const freeKey = `tracks/${id}/${crypto.randomUUID()}.mp3`, premKey = `premium/tracks/${id}/${crypto.randomUUID()}.m4a`;
const free = { id, audio_key: freeKey, access: "free" };
const prem = { id, audio_key: premKey, access: "premium" };
const run = (o) => authorizeStream(o);

check("chưa đăng nhập → 401 (kể cả bài free / không có bài)", [free, prem, null].every((track) => same(run({ user: null, track, premium: true }), { status: 401, error: "not_signed_in" })));
check("không đọc được bài (không tồn tại / RLS chặn) → 404", same(run({ user, track: null, premium: true }), { status: 404, error: "not_found" }));
check("bài free: user nào cũng 302 public tới key", [true, false, null, undefined].every((p) => same(run({ user, track: free, premium: p }), { status: 302, kind: "public", audioKey: freeKey })));
check("bài premium + user premium → 302 signed", same(run({ user, track: prem, premium: true }), { status: 302, kind: "signed", audioKey: premKey }));
check("bài premium + user free → 403 premium_required", same(run({ user, track: prem, premium: false }), { status: 403, error: "premium_required" }));
check("bài premium + không biết premium (null / undefined) → 403 (fail closed)", [null, undefined].every((p) => run({ user, track: prem, premium: p }).status === 403));
check("user free không biết key hỏng của bài premium: vẫn 403, không 500", run({ user, track: { ...prem, audio_key: "tracks/x/y.mp3" }, premium: false }).status === 403);
check("bài premium nhưng key không nằm đúng thư mục premium của bài → 500 invalid_track", [`tracks/${id}/${crypto.randomUUID()}.mp3`, `premium/tracks/${other}/${crypto.randomUUID()}.mp3`, "https://evil.example/x.mp3"].every((audio_key) => same(run({ user, track: { ...prem, audio_key }, premium: true }), { status: 500, error: "invalid_track" })));
check("bài ghi free nhưng key premium → 500 (không phát qua đường công khai)", same(run({ user, track: { ...free, audio_key: premKey }, premium: true }), { status: 500, error: "invalid_track" }));
check("bài free với link ngoài (http…) → 302 public giữ nguyên", same(run({ user, track: { ...free, audio_key: "https://cdn.example/x.mp3" }, premium: false }), { status: 302, kind: "public", audioKey: "https://cdn.example/x.mp3" }));
check("thiếu cột access (chưa chạy 0009: undefined / null) → coi là free", [undefined, null].every((access) => run({ user, track: { id, audio_key: freeKey, access }, premium: false }).kind === "public"));
check("access lạ → 500 invalid_track (không đoán)", ["Premium", "paid", ""].every((access) => run({ user, track: { ...free, access }, premium: true }).status === 500));
check("audio_key rỗng / null → 404", [null, ""].every((audio_key) => run({ user, track: { ...free, audio_key }, premium: true }).status === 404 && run({ user, track: { ...prem, audio_key }, premium: true }).status === 404));

// đối chiếu với track-key-access (file này tự lặp tiền tố nên phải chắc không lệch)
const keys = [premKey, freeKey, `premium/tracks/${other}/${crypto.randomUUID()}.mp3`, `premium/tracks/${id}/../x.mp3`, "https://x/y.mp3"];
check("quyết định 'signed' ⇒ key cũng hợp lệ theo keyMatchesAccess(premium)", keys.every((audio_key) => run({ user, track: { ...prem, audio_key }, premium: true }).kind !== "signed" || keyMatchesAccess(id, audio_key, "premium")));
check("mọi key hợp lệ theo keyMatchesAccess(premium) đều được 'signed'", keys.filter((k) => keyMatchesAccess(id, k, "premium")).every((audio_key) => run({ user, track: { ...prem, audio_key }, premium: true }).kind === "signed"));

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
