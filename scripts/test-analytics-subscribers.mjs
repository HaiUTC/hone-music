// Người đăng ký / gia đình / cột Premium / thông báo lỗi admin (Plan 7 bước 4–5) với Supabase GIẢ. Chạy: node scripts/test-analytics-subscribers.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb } from "./lib/fake-sb.mjs";
const { getSubscribers, getUserPlans, userPlan, FAMILY_MEMBER_LIMIT } = await import("../src/use-cases/analytics/get-subscribers.ts");
const { adminErrorMessage } = await import("../src/use-cases/analytics/admin-tools.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const NOW = new Date("2026-12-05T10:00:00Z"), MS = NOW.getTime();
const id = (x) => `${x.padEnd(8, "0")}-0000-4000-8000-000000000000`;
const [U1, U2, U3, U4, U5, U6, U7] = ["a1", "b1", "c1", "d1", "e1", "f1", "a2"].map(id);
const sub = (user_id, plan, interval, status, extra = {}) => ({ user_id, plan, interval, status, current_period_end: "2027-01-05T00:00:00Z", created_at: "2026-10-01T00:00:00Z", updated_at: "2026-10-01T00:00:00Z", ...extra });
const db = () => ({
  subscriptions: [
    sub(U1, "individual", "month", "active", { created_at: "2026-11-20T00:00:00Z" }),
    sub(U2, "family", "year", "active"),
    sub(U3, "individual", "year", "canceled", { updated_at: "2026-11-25T00:00:00Z", current_period_end: "2026-11-25T00:00:00Z" }),
    sub(U4, "family", "month", "canceled", { updated_at: "2026-10-05T00:00:00Z", current_period_end: "2026-10-05T00:00:00Z" }),
  ],
  family_members: [{ member_id: U5, owner_id: U2, joined_at: "2026-11-02T00:00:00Z" }, { member_id: U6, owner_id: U2, joined_at: "2026-11-01T00:00:00Z" }, { member_id: U7, owner_id: U4, joined_at: "2026-10-02T00:00:00Z" }, { member_id: U3, owner_id: U1, joined_at: "2026-11-03T00:00:00Z" }], // U3 nằm trong "gia đình" của U1 dù U1 chỉ có gói Individual (dữ liệu cũ / lệch)
  profiles: [U1, U2, U3, U4, U5, U6].map((x, i) => ({ id: x, display_name: x === U4 ? "Aaa" : `User${i + 1}` })), // U7 đã xoá khỏi profiles
});
const rpc = { admin_family_invite_counts: () => [{ owner_id: U2, pending: "2" }] };
const sb = (o = {}, d = db()) => fakeSb(d, { rpc, ...o });

// ── userPlan (thuần)
const S = (plan, status, end = "2027-01-05T00:00:00Z") => ({ user_id: "x", plan, interval: "month", status, current_period_end: end, created_at: null, updated_at: null });
check("userPlan: gói của mình còn hiệu lực → tên gói + ngày hết", J(userPlan(S("individual", "active"), null, MS)) === J({ label: "Individual", until: "2027-01-05T00:00:00Z" }) && userPlan(S("family", "trialing"), null, MS).label === "Family");
check("userPlan: gói hết hạn / đã huỷ → Free", userPlan(S("individual", "canceled"), null, MS).label === "Free" && userPlan(null, null, MS).label === "Free");
check("userPlan: past_due còn trong ân hạn 3 ngày → vẫn có; quá ân hạn → Free", userPlan(S("individual", "past_due", "2026-12-03T00:00:00Z"), null, MS).label === "Individual" && userPlan(S("individual", "past_due", "2026-12-01T00:00:00Z"), null, MS).label === "Free");
check("userPlan: thành viên Family của chủ còn gói → 'Family member' + ngày của chủ", J(userPlan(null, S("family", "active"), MS)) === J({ label: "Family member", until: "2027-01-05T00:00:00Z" }));
check("userPlan: chủ không phải gói family, hoặc gói chủ hết hạn → Free", userPlan(null, S("individual", "active"), MS).label === "Free" && userPlan(null, S("family", "canceled"), MS).label === "Free");
check("userPlan: gói riêng hợp lệ thắng 'Family member'", userPlan(S("individual", "active"), S("family", "active"), MS).label === "Individual");
check("userPlan: gói riêng hết hạn nhưng chủ Family còn → Family member", userPlan(S("individual", "canceled"), S("family", "active"), MS).label === "Family member");

// ── getSubscribers
const r = await getSubscribers(sb(), NOW);
check("đếm gói đang tính doanh thu theo gói × chu kỳ", J(r.counts) === J({ individual_month: 1, individual_year: 0, family_month: 0, family_year: 1, total: 2 }), J(r.counts));
check("MRR = Individual tháng 1290 + Family năm 24900/12 (2075) = 3365", r.mrrCents === 3365, String(r.mrrCents));
check("người mới 30 ngày = 1 (U1); người huỷ 30 ngày = 1 (U3), U4 huỷ từ tháng 10 không tính", r.added30 === 1 && r.canceled30 === 1, J([r.added30, r.canceled30]));
check("gia đình: chủ còn gói family xếp trước (dù tên đứng sau theo bảng chữ cái), rồi theo tên", r.families.map((f) => f.ownerName).join() === "User2,Aaa,User1" && r.families.map((f) => f.active).join() === "true,false,false", J(r.families.map((f) => [f.ownerName, f.active])));
check("gia đình U2: 2 thành viên xếp theo ngày vào (sớm nhất trước), số link mời còn hiệu lực = 2", J(r.families[0].members.map((m) => m.name)) === J(["User6", "User5"]) && r.families[0].pendingInvites === 2, J(r.families[0]));
check("chủ chỉ có gói Individual (không phải Family) KHÔNG được coi là gia đình đang hoạt động, vẫn hiện để admin dọn", r.families[2].ownerName === "User1" && r.families[2].active === false && r.families[2].members.length === 1);
check("gia đình hết gói vẫn hiện để admin gỡ thành viên; thành viên đã xoá hiện '(deleted user)'", r.families[1].members.length === 1 && r.families[1].members[0].name === "(deleted user)" && r.families[1].status === "canceled" && r.families[1].pendingInvites === 0, J(r.families[1]));
check("KHÔNG có mã mời trong kết quả", !J(r).includes("code") && !J(r).includes("invite_code"));
check("chỉ hỏi số link mời bằng RPC (không đọc bảng family_invites)", await (async () => { const s = sb(); await getSubscribers(s, NOW); return s.calls.includes("rpc:admin_family_invite_counts") && !s.calls.includes("family_invites"); })());
check("FAMILY_MEMBER_LIMIT = 3 (khớp 0009b)", FAMILY_MEMBER_LIMIT === 3);
const none = await getSubscribers(sb({}, { subscriptions: [], family_members: [], profiles: [] }), NOW);
check("chưa có ai: tất cả 0, không gia đình, không truy vấn tên", none.counts.total === 0 && none.mrrCents === 0 && none.families.length === 0 && none.added30 === 0);
check("lỗi đọc subscriptions → ném", await (async () => { try { await getSubscribers(sb({ fail: { subscriptions: "boom" } }), NOW); return false; } catch (e) { return /subscriptions: boom/.test(e.message); } })());
check("RPC link mời lỗi (chưa chạy migration / không phải admin) → ném nêu tên hàm", await (async () => { try { await getSubscribers(sb({ rpc: {} }), NOW); return false; } catch (e) { return /admin_family_invite_counts/.test(e.message); } })());

// ── getUserPlans
const plans = await getUserPlans(sb(), NOW);
check("cột Premium: U1 Individual, U2 Family, thành viên của U2 là Family member", plans[U1].label === "Individual" && plans[U2].label === "Family" && plans[U5].label === "Family member" && plans[U6].label === "Family member", J(plans));
check("người đã huỷ / thành viên của gia đình hết gói / không có gói → không có trong kết quả (= Free)", !(U3 in plans) && !(U4 in plans) && !(U7 in plans) && Object.keys(plans).length === 4, J(Object.keys(plans)));
check("lỗi đọc → ném", await (async () => { try { await getUserPlans(sb({ fail: { family_members: "boom" } }), NOW); return false; } catch { return true; } })());

// ── adminErrorMessage
check("thông báo lỗi: biết các mã admin_*", adminErrorMessage("last_member").includes("only member") && adminErrorMessage("not_a_member").includes("no longer a member") && adminErrorMessage("playlist_not_found").includes("no longer exists") && adminErrorMessage("admins only") === "Admins only");
check("thông báo lỗi: lỗi lạ / rỗng / null → chung chung, KHÔNG lộ nguyên văn", adminErrorMessage('duplicate key value violates "secret_table_pkey"') === "Something went wrong. Please try again." && adminErrorMessage("") === adminErrorMessage(null) && adminErrorMessage(undefined) === "Something went wrong. Please try again.");
check("thông báo lỗi: tìm mã nằm trong câu của Postgres", adminErrorMessage("ERROR: last_member (P0001)").includes("only member"));

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
