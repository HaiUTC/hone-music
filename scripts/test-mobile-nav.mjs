// Thanh tab dưới của iPhone: tab nào sáng theo đường dẫn. Không cần mạng / .env.local. Chạy: node scripts/test-mobile-nav.mjs (Node >= 22)
import "./lib/ts-alias.mjs";
const { activeTab, MOBILE_TABS } = await import("../src/use-cases/mobile-nav.ts");
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const cases = [["/", "home"], ["/search", "search"], ["/search?q=abc", "search"], ["/search/", "search"], ["/library", "library"], ["/premium", "premium"], ["/premium/", "premium"],
  ["/playlist/abc", null], ["/artist/1", null], ["/user/1", null], ["/liked", null], ["/ai-music", null], ["/searching", null], ["/premiumx", null], ["", "home"]];
for (const [p, want] of cases) check(`${JSON.stringify(p)} → ${want}`, activeTab(p) === want, String(activeTab(p)));
check("4 tab, href khác nhau, đều bắt đầu bằng /", MOBILE_TABS.length === 4 && new Set(MOBILE_TABS.map((t) => t.href)).size === 4 && MOBILE_TABS.every((t) => t.href.startsWith("/")));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
