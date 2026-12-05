// Chạy: node scripts/test-is-locked.mjs (Node >= 22.18). Thuần logic, không mạng.
import { hasPlayable, isLocked, nextPlayableIndex, playableIndexFrom } from "../src/use-cases/is-locked.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const F = { access: "free" }, P = { access: "premium" }, N = {}; // N: bài chưa có access (cột chưa có) = free

check("isLocked: premium + user free → khoá", isLocked(P, false));
check("isLocked: premium + user premium → mở", !isLocked(P, true));
check("isLocked: bài free / thiếu access → không bao giờ khoá", [false, true, null, undefined].every((p) => !isLocked(F, p) && !isLocked(N, p) && !isLocked({ access: null }, p)));
check("isLocked: chưa biết premium (null / undefined) → KHÔNG khoá", !isLocked(P, null) && !isLocked(P, undefined));
check("isLocked: track null / undefined → không khoá", !isLocked(null, false) && !isLocked(undefined, false));

const q = [F, P, P, F, P]; // 0:free 1:P 2:P 3:free 4:P
check("next: bỏ qua bài khoá (0 → 3)", nextPlayableIndex(q, 0, 1, false) === 3);
check("prev: bỏ qua bài khoá (3 → 0)", nextPlayableIndex(q, 3, -1, false) === 0);
check("user premium: không bỏ qua gì (0 → 1)", nextPlayableIndex(q, 0, 1, true) === 1);
check("chưa biết premium: không bỏ qua gì", nextPlayableIndex(q, 0, 1, null) === 1);
check("hết hàng đợi (không wrap) → -1", nextPlayableIndex(q, 3, 1, false) === -1 && nextPlayableIndex(q, 0, -1, false) === -1);
check("còn bài phía sau nhưng toàn bài khoá → -1", nextPlayableIndex([F, P, P], 0, 1, false) === -1);
check("wrap: 3 → (4 khoá) → quay về 0", nextPlayableIndex(q, 3, 1, false, true) === 0);
check("wrap ngược: 0 → (4 khoá) → 3", nextPlayableIndex(q, 0, -1, false, true) === 3);
check("wrap: chỉ còn đúng bài hiện tại phát được → -1 (không trả lại chính nó)", nextPlayableIndex([F, P, P], 0, 1, false, true) === -1 && nextPlayableIndex([P, F, P], 1, -1, false, true) === -1);
check("wrap: hàng đợi 1 bài → -1", nextPlayableIndex([F], 0, 1, true, true) === -1 && nextPlayableIndex([F], 0, 1, true, false) === -1);
check("hàng đợi toàn bài khoá (user free) → -1 mọi hướng", [1, -1].every((d) => [0, 1, 2].every((i) => nextPlayableIndex([P, P, P], i, d, false, true) === -1 && nextPlayableIndex([P, P, P], i, d, false) === -1)));
check("hàng đợi rỗng / from không hợp lệ → -1", nextPlayableIndex([], 0, 1, false) === -1 && nextPlayableIndex(q, 1.5, 1, false) === -1 && nextPlayableIndex(q, NaN, 1, false) === -1);

check("playableIndexFrom: tính cả vị trí xuất phát (bài free → chính nó)", playableIndexFrom(q, 0, 1, false) === 0 && playableIndexFrom(q, 3, 1, false) === 3);
check("playableIndexFrom: bắt đầu ở bài khoá → bài phát được kế tiếp", playableIndexFrom(q, 1, 1, false) === 3 && playableIndexFrom(q, 2, -1, false) === 0);
check("playableIndexFrom: ngoài phạm vi → -1 (không wrap)", playableIndexFrom(q, 5, 1, false) === -1 && playableIndexFrom(q, -1, 1, false) === -1);
check("playableIndexFrom: wrap với start ngoài phạm vi → vẫn tìm được", playableIndexFrom(q, 5, 1, false, true) === 0 && playableIndexFrom(q, -1, -1, false, true) === 3);
check("playableIndexFrom: toàn bài khoá → -1", playableIndexFrom([P, P], 0, 1, false, true) === -1);

check("hasPlayable: có ít nhất một bài nghe được", hasPlayable(q, false) && hasPlayable([P], true) && hasPlayable([P], null) && !hasPlayable([P, P], false) && !hasPlayable([], false));

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
