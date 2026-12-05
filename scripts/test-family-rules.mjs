// Luật gói Family thuần (phản chiếu RPC trong 0009b_family.sql). Không cần mạng / .env.local. Chạy: node scripts/test-family-rules.mjs (Node >= 22.18)
import { FAMILY_INVITE_TTL_MS, FAMILY_MAX_MEMBERS, FAMILY_MAX_PENDING_INVITES, checkCreateInvite, checkJoin, familyErrorMessage, isInvitePending, parseFamilyError, seatsLeft } from "../src/use-cases/family-rules.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const now = Date.UTC(2026, 11, 5), DAY = 86_400_000;
const base = { invite: { ownerId: "owner", usedBy: null, expiresAt: new Date(now + DAY).toISOString() }, joinerId: "me", now, ownerFamilyActive: true, joinerAlreadyInFamily: false, memberCount: 0 };
const err = (patch) => { const r = checkJoin({ ...base, ...patch }); return r.ok ? "ok" : r.error; };

check("hằng số: chủ + 3 thành viên = 4 người; tối đa 3 lời mời chờ; hạn 7 ngày", FAMILY_MAX_MEMBERS === 3 && FAMILY_MAX_PENDING_INVITES === 3 && FAMILY_INVITE_TTL_MS === 7 * DAY);
check("seatsLeft: 0→3, 2→1, 3→0, 5→0 (không âm)", seatsLeft(0) === 3 && seatsLeft(2) === 1 && seatsLeft(3) === 0 && seatsLeft(5) === 0);
check("vào được: link hợp lệ, còn chỗ", err({}) === "ok");
check("thành viên thứ 1, 2, 3 vào được; người thứ 4 bị từ chối (family_full)", err({ memberCount: 0 }) === "ok" && err({ memberCount: 1 }) === "ok" && err({ memberCount: 2 }) === "ok" && err({ memberCount: 3 }) === "family_full");
check("link đã dùng → invite_used", err({ invite: { ...base.invite, usedBy: "someone" } }) === "invite_used");
check("link hết hạn → invite_expired (đúng lúc hết hạn cũng hết)", err({ invite: { ...base.invite, expiresAt: new Date(now - 1).toISOString() } }) === "invite_expired" && err({ invite: { ...base.invite, expiresAt: new Date(now).toISOString() } }) === "invite_expired");
check("chủ tự vào gia đình mình → own_family", err({ joinerId: "owner" }) === "own_family");
check("chủ hết gói family → family_inactive", err({ ownerFamilyActive: false }) === "family_inactive");
check("người đã trong gia đình khác → already_in_family", err({ joinerAlreadyInFamily: true }) === "already_in_family");
check("thứ tự kiểm tra giống SQL: đã dùng thắng hết hạn; hết hạn thắng đầy; đầy thua already_in_family", err({ invite: { ...base.invite, usedBy: "x", expiresAt: new Date(now - 1).toISOString() } }) === "invite_used" && err({ invite: { ...base.invite, expiresAt: new Date(now - 1).toISOString() }, memberCount: 3 }) === "invite_expired" && err({ joinerAlreadyInFamily: true, memberCount: 3 }) === "already_in_family");

const ci = (p) => { const r = checkCreateInvite(p); return r.ok ? "ok" : r.error; };
check("tạo lời mời: cần gói family hợp lệ", ci({ ownerFamilyActive: false, pendingInvites: 0 }) === "family_plan_required");
check("tạo lời mời: tối đa 3 link chờ (0,1,2 được; 3 bị chặn)", ci({ ownerFamilyActive: true, pendingInvites: 0 }) === "ok" && ci({ ownerFamilyActive: true, pendingInvites: 2 }) === "ok" && ci({ ownerFamilyActive: true, pendingInvites: 3 }) === "invite_limit");
check("isInvitePending: chưa dùng + còn hạn", isInvitePending({ usedBy: null, expiresAt: new Date(now + 1).toISOString() }, now) && !isInvitePending({ usedBy: "x", expiresAt: new Date(now + DAY).toISOString() }, now) && !isInvitePending({ usedBy: null, expiresAt: new Date(now).toISOString() }, now));

check("parseFamilyError nhận mã lỗi trong message của Postgres", parseFamilyError("family_full") === "family_full" && parseFamilyError('{"message":"invite_expired"}') === "invite_expired" && parseFamilyError("P0001: already_in_family") === "already_in_family");
check("parseFamilyError: lỗi lạ / rỗng → null (UI hiện câu chung, không lộ lỗi DB)", parseFamilyError("permission denied for table x") === null && parseFamilyError("") === null && parseFamilyError(null) === null && parseFamilyError(undefined) === null);
check("mọi mã lỗi đều có câu hiển thị khác rỗng", ["not_authenticated", "family_plan_required", "invite_limit", "invalid_invite", "invite_used", "invite_expired", "own_family", "family_inactive", "already_in_family", "family_full", "not_a_member"].every((e) => familyErrorMessage(e)?.length > 5 && parseFamilyError(e) === e));

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
