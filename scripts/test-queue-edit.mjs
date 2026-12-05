// Sửa hàng đợi (thuần logic): thêm cuối, chèn kế tiếp, kéo đổi chỗ, lọc trùng. Chạy: node scripts/test-queue-edit.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { appended, insertedNext, moved, onlyNew, QUEUE_MAX } = await import("../src/use-cases/queue-edit.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const t = (id) => ({ id });
const ids = (q) => q.map((x) => x.id).join();
const Q = ["a", "b", "c", "d", "e"].map(t);

// appended
check("appended: thêm vào cuối, đúng thứ tự", ids(appended(Q, [t("x"), t("y")])) === "a,b,c,d,e,x,y");
check("appended: không sửa mảng đầu vào", (() => { const copy = ids(Q); appended(Q, [t("x")]); return ids(Q) === copy; })());
check("appended: thêm mảng rỗng → giữ nguyên", ids(appended(Q, [])) === "a,b,c,d,e");
const big = Array.from({ length: QUEUE_MAX - 2 }, (_, i) => t(`q${i}`));
check("appended: gần đầy → chỉ nhận phần còn chỗ, không cắt bài đang có", (() => { const r = appended(big, [t("x"), t("y"), t("z")]); return r.length === QUEUE_MAX && r.at(-1).id === "y" && r[0].id === "q0"; })());
check("appended: đã đầy → không thêm gì", appended(Array.from({ length: QUEUE_MAX }, (_, i) => t(`q${i}`)), [t("x")]).length === QUEUE_MAX);

// insertedNext
check("insertedNext: chèn ngay sau bài đang phát (index 1)", ids(insertedNext(Q, 1, [t("x"), t("y")])) === "a,b,x,y,c,d,e");
check("insertedNext: đang phát bài cuối → chèn vào cuối", ids(insertedNext(Q, 4, [t("x")])) === "a,b,c,d,e,x");
check("insertedNext: index ngoài phạm vi không làm hỏng (kẹp về đầu / cuối)", ids(insertedNext(Q, 99, [t("x")])) === "a,b,c,d,e,x" && ids(insertedNext(Q, -5, [t("x")])) === "x,a,b,c,d,e");
check("insertedNext: hàng đợi rỗng", ids(insertedNext([], 0, [t("x")])) === "x");
check("insertedNext: không sửa mảng đầu vào", (() => { const copy = ids(Q); insertedNext(Q, 1, [t("x")]); return ids(Q) === copy; })());
check("insertedNext: đầy → không vượt QUEUE_MAX", insertedNext(Array.from({ length: QUEUE_MAX }, (_, i) => t(`q${i}`)), 0, [t("x")]).length === QUEUE_MAX);

// moved (đang phát = index 1 → chỉ c,d,e kéo được)
check("moved: kéo e lên ngay sau bài đang phát (4 → 2)", ids(moved(Q, 1, 4, 2)) === "a,b,e,c,d");
check("moved: kéo c xuống cuối (2 → 4)", ids(moved(Q, 1, 2, 4)) === "a,b,d,e,c");
check("moved: kề nhau (2 → 3)", ids(moved(Q, 1, 2, 3)) === "a,b,d,c,e");
check("moved: kéo BÀI ĐANG PHÁT (from = index) → null", moved(Q, 1, 1, 3) === null);
check("moved: kéo bài đã qua (from < index) → null", moved(Q, 1, 0, 3) === null);
check("moved: thả vào chỗ của bài đang phát / đã qua (to ≤ index) → null", moved(Q, 1, 3, 1) === null && moved(Q, 1, 3, 0) === null);
check("moved: ngoài hàng đợi → null", moved(Q, 1, 9, 2) === null && moved(Q, 1, 2, 9) === null && moved(Q, 1, -1, 2) === null);
check("moved: from = to → null (không đổi)", moved(Q, 1, 3, 3) === null);
check("moved: số không nguyên / NaN → null", moved(Q, 1, 2.5, 3) === null && moved(Q, 1, NaN, 3) === null && moved(Q, 1, 2, undefined) === null);
check("moved: không sửa mảng đầu vào; vẫn đủ bài, không mất không thêm", (() => { const r = moved(Q, 1, 4, 2); return ids(Q) === "a,b,c,d,e" && [...r].map((x) => x.id).sort().join() === "a,b,c,d,e"; })());
check("moved: bài đang phát (b) giữ nguyên vị trí index 1 sau mọi lần kéo hợp lệ", (() => { let q = Q; for (const [f, to] of [[4, 2], [2, 3], [3, 4], [4, 2]]) q = moved(q, 1, f, to) ?? q; return q[1].id === "b" && q[0].id === "a"; })());

// onlyNew
check("onlyNew: bỏ bài đã có trong hàng đợi", ids(onlyNew(Q, [t("c"), t("x"), t("a"), t("y")])) === "x,y");
check("onlyNew: bỏ bài trùng NHAU trong danh sách thêm (giữ lần đầu)", ids(onlyNew(Q, [t("x"), t("y"), t("x")])) === "x,y");
check("onlyNew: hàng đợi rỗng → giữ nguyên danh sách (đã bỏ trùng)", ids(onlyNew([], [t("x"), t("x"), t("y")])) === "x,y");
check("onlyNew: không sửa đầu vào", (() => { const inc = [t("c"), t("x")]; onlyNew(Q, inc); return ids(inc) === "c,x" && ids(Q) === "a,b,c,d,e"; })());
check("onlyNew: giữ nguyên các trường khác của bài (trả đúng đối tượng gốc)", (() => { const x = { id: "x", title: "X" }; return onlyNew(Q, [x])[0] === x; })());

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
