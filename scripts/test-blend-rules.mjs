// Luật Blend (thuần logic). Chạy: node scripts/test-blend-rules.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { BLEND, BLEND_MESSAGES, checkAccept, inviteExpiry, blendName, blendDescription } = await import("../src/use-cases/recommend/blend-rules.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const NOW = new Date("2026-12-05T12:00:00Z");
const row = (o = {}) => ({ id: "b1", inviter_id: "A", target_id: "B", status: "pending", expires_at: new Date(NOW.getTime() + 3_600_000).toISOString(), playlist_id: null, ...o });
const code = (r, me, now = NOW) => { const c = checkAccept(r, me, now); return c.ok ? "ok" : c.code; };

check("người nhận + còn hạn → ok", code(row(), "B") === "ok");
check("không có hàng → invalid", code(null, "B") === "invalid");
check("người lạ (không phải người nhận / người mời) → invalid, không lộ gì", code(row(), "C") === "invalid");
check("người mời tự mở link của mình → self", code(row(), "A") === "self");
check("người nhận mở lại link đã nhận → done", code(row({ status: "accepted", playlist_id: "p1" }), "B") === "done");
check("người LẠ mở link đã nhận → vẫn invalid (không lộ playlist)", code(row({ status: "accepted", playlist_id: "p1" }), "C") === "invalid");
check("status expired → expired", code(row({ status: "expired" }), "B") === "expired");
check("quá expires_at dù status còn pending → expired", code(row({ expires_at: new Date(NOW.getTime() - 1).toISOString() }), "B") === "expired");
check("đúng khoảnh khắc expires_at → đã hết hạn (không còn 'còn hạn')", code(row({ expires_at: NOW.toISOString() }), "B") === "expired");
check("hạn = now + 7 ngày", inviteExpiry(NOW).getTime() - NOW.getTime() === 7 * 86_400_000 && BLEND.inviteDays === 7);
check("mọi mã lỗi đều có thông báo; 'invalid' không nhắc tới người hay playlist", Object.values(BLEND_MESSAGES).every((m) => m.length > 0) && !/@|playlist/.test(BLEND_MESSAGES.invalid));
check("tên + mô tả playlist", blendName("An", "Bình") === "An + Bình" && blendDescription("An", "Bình") === "A blend of An and Bình's favorites.");
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
