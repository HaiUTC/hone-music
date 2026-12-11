// Thông báo lời mời Blend ở Home (Supabase GIẢ). Chạy: node scripts/test-blend-invites.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb } from "./lib/fake-sb.mjs";
const { listPendingBlendInvites } = await import("../src/use-cases/recommend/list-blend-invites.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = (v) => JSON.stringify(v);
const NOW = new Date("2026-12-05T12:00:00Z");
const at = (d) => new Date(NOW.getTime() + d * 86_400_000).toISOString();
const B = (id, inviter, target, status, exp, created) => ({ id, code: `code-${id}`, inviter_id: inviter, target_id: target, status, expires_at: at(exp), created_at: at(created) });
const people = [{ id: "A", display_name: "An" }, { id: "C", display_name: "Chi" }, { id: "D", display_name: "Dũng" }];

const db = { public_profiles: people, blends: [
  B("1", "A", "ME", "pending", 3, -2),   // hợp lệ, cũ hơn
  B("2", "C", "ME", "pending", 5, -1),   // hợp lệ, mới hơn
  B("3", "D", "ME", "pending", -1, -3),  // hết hạn
  B("4", "A", "ME", "accepted", 3, -4),  // đã nhận
  B("5", "A", "ME", "expired", 3, -5),   // đã đánh dấu hết hạn
  B("6", "A", "OTHER", "pending", 3, -1), // của người khác
  B("7", "ME", "A", "pending", 3, -1),   // ME là người mời, không phải người nhận
] };
const r = await listPendingBlendInvites(fakeSb(db), "ME", NOW);
check("chỉ lời mời pending, chưa hết hạn, ME là người nhận", J(r.map((x) => x.code)) === J(["code-2", "code-1"]), J(r));
check("mới nhất trước", r[0].inviterName === "Chi" && r[1].inviterName === "An");
check("trả hạn dùng + mã để dựng /blend/<code>", r[0].expiresAt === at(5) && r[0].code === "code-2");
check("không có lời mời → []", J(await listPendingBlendInvites(fakeSb({ public_profiles: people, blends: [] }), "ME", NOW)) === "[]");
check("người mời đã bị xoá khỏi profile → tên 'Someone' (không ném)", (await listPendingBlendInvites(fakeSb({ public_profiles: [], blends: [B("9", "GONE", "ME", "pending", 2, -1)] }), "ME", NOW))[0]?.inviterName === "Someone");
const many = { public_profiles: people, blends: Array.from({ length: 9 }, (_, i) => B(`m${i}`, "A", "ME", "pending", 3, -i - 1)) };
check("tối đa 5 lời mời", (await listPendingBlendInvites(fakeSb(many), "ME", NOW)).length === 5);
check("DB lỗi → [] (Home vẫn hiện, chỉ thiếu thông báo)", J(await listPendingBlendInvites(fakeSb(db, { fail: { blends: "down" } }), "ME", NOW)) === "[]");

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
