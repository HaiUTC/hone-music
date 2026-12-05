// Lyrics toàn màn hình (thuần logic): quyền mở + quay vòng Tab. Chạy: node scripts/test-immersive.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { immersiveAccess, trapTab, IMMERSIVE_UPGRADE_REASON } = await import("../src/use-cases/immersive.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

check("Premium → mở", immersiveAccess(true) === "open");
check("Free → mời nâng cấp", immersiveAccess(false) === "upgrade");
check("chưa biết quyền (null / undefined) → mở (không nháy khoá lúc mới vào app)", immersiveAccess(null) === "open" && immersiveAccess(undefined) === "open");
check("lý do nâng cấp có chữ rõ ràng", /Premium/.test(IMMERSIVE_UPGRADE_REASON));

const items = ["close", "prev", "play", "next", "seek"];
check("Tab ở phần tử cuối → về đầu", trapTab(items, "seek", false) === "close");
check("Shift+Tab ở phần tử đầu → xuống cuối", trapTab(items, "close", true) === "seek");
check("Tab ở giữa → để trình duyệt tự xử lý (null)", trapTab(items, "play", false) === null && trapTab(items, "play", true) === null);
check("Tab ở phần tử đầu / Shift+Tab ở phần tử cuối → bình thường (null)", trapTab(items, "close", false) === null && trapTab(items, "seek", true) === null);
check("focus đang ở NGOÀI hộp thoại → kéo vào (Tab → đầu, Shift+Tab → cuối)", trapTab(items, "outside", false) === "close" && trapTab(items, "outside", true) === "seek" && trapTab(items, null, false) === "close" && trapTab(items, null, true) === "seek");
check("không có phần tử nào → null", trapTab([], null, false) === null && trapTab([], "x", true) === null);
check("chỉ một phần tử: Tab và Shift+Tab đều giữ ở chính nó", trapTab(["only"], "only", false) === "only" && trapTab(["only"], "only", true) === "only");

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
