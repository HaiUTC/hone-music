// Đường dẫn tab Premium trong hồ sơ + tham số Stripe Portal (thuần logic). Chạy: node scripts/test-billing-paths.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { parseProfileTab, parsePremiumView, premiumPath, premiumAliasTarget } = await import("../src/use-cases/billing-paths.ts");
const { parsePortalFlow, portalParams, createPortalUrl } = await import("../src/use-cases/portal-session.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const U = "123e4567-e89b-42d3-a456-426614174000";

check("tab: premium / mặc định profile; lạ, rỗng, sai kiểu → profile", parseProfileTab("premium") === "premium" && [undefined, null, "", "Premium", "billing", 5, {}].every((v) => parseProfileTab(v) === "profile") && parseProfileTab(["premium", "x"]) === "premium");
check("view: plans / history / mặc định overview", parsePremiumView("plans") === "plans" && parsePremiumView("history") === "history" && [undefined, "", "x", "PLANS", 3].every((v) => parsePremiumView(v) === "overview") && parsePremiumView(["history"]) === "history");
check("premiumPath: mặc định chỉ có tab", premiumPath(U) === `/user/${U}?tab=premium`);
check("premiumPath: thêm view / notice, bỏ tham số rỗng / undefined", premiumPath(U, { view: "plans", notice: "bad_plan", skip: undefined, empty: "" }) === `/user/${U}?tab=premium&view=plans&notice=bad_plan`);
check("premiumPath: giá trị được mã hoá URL (không chèn được tham số)", premiumPath(U, { notice: "a&tab=profile#x" }) === `/user/${U}?tab=premium&notice=a%26tab%3Dprofile%23x`);
check("premiumPath: không thể ghi đè tab", premiumPath(U, { tab: "profile" }).includes("tab=profile") === true && parseProfileTab(new URL(premiumPath(U, { tab: "profile" }), "http://x").searchParams.get("tab")) === "profile");
check("link cũ /premium?checkout=success&session_id=cs_1 → tab Premium, giữ query", premiumAliasTarget(U, new URLSearchParams("checkout=success&session_id=cs_1")) === `/user/${U}?tab=premium&checkout=success&session_id=cs_1`);
check("link cũ không query → chỉ tab Premium; query có `tab` bị bỏ (không đổi sang tab khác)", premiumAliasTarget(U, new URLSearchParams("")) === `/user/${U}?tab=premium` && premiumAliasTarget(U, new URLSearchParams("tab=profile&joined=1")) === `/user/${U}?tab=premium&joined=1`);

// portal
check("flow: cancel / payment / mặc định manage", parsePortalFlow("cancel") === "cancel" && parsePortalFlow("payment") === "payment" && [undefined, "", "x", "CANCEL", 5].every((v) => parsePortalFlow(v) === "manage"));
const base = { customer: "cus_1", returnUrl: "https://x/u" };
check("manage: chỉ customer + return_url", J(portalParams({ ...base, flow: "manage" })) === J({ customer: "cus_1", return_url: "https://x/u" }));
check("cancel: deep link huỷ đúng gói", J(portalParams({ ...base, flow: "cancel", subscriptionId: "sub_1" }).flow_data) === J({ type: "subscription_cancel", subscription_cancel: { subscription: "sub_1" } }));
check("cancel thiếu id gói → mở trang chung (không deep link hỏng)", portalParams({ ...base, flow: "cancel" }).flow_data === undefined && portalParams({ ...base, flow: "cancel", subscriptionId: null }).flow_data === undefined);
check("payment: mở thẳng màn đổi thẻ", J(portalParams({ ...base, flow: "payment" }).flow_data) === J({ type: "payment_method_update" }));
{
  const seen = [];
  const url = await createPortalUrl(async (p) => { seen.push(p); return { url: "https://portal/1" }; }, { ...base, flow: "cancel", subscriptionId: "sub_1" });
  check("thành công: một lần gọi, trả URL", url === "https://portal/1" && seen.length === 1 && !!seen[0].flow_data);
  const seen2 = [];
  const u2 = await createPortalUrl(async (p) => { seen2.push(p); if (p.flow_data) throw new Error("flow not enabled"); return { url: "https://portal/general" }; }, { ...base, flow: "payment" });
  check("Stripe từ chối deep link → thử lại bằng trang Portal chung", u2 === "https://portal/general" && seen2.length === 2 && seen2[1].flow_data === undefined);
  let threw = false;
  try { await createPortalUrl(async () => { throw new Error("down"); }, { ...base, flow: "manage" }); } catch { threw = true; }
  check("manage lỗi → ném (không thử lại vô nghĩa)", threw);
  let calls = 0, threw2 = false;
  try { await createPortalUrl(async () => { calls++; throw new Error("down"); }, { ...base, flow: "payment" }); } catch { threw2 = true; }
  check("deep link lỗi rồi trang chung cũng lỗi → ném, đúng 2 lần gọi", threw2 && calls === 2);
}

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
