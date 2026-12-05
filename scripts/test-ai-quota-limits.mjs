// Hạn mức AI cho các tính năng KHÁC (search không có hạn mức). Chạy: node scripts/test-ai-quota-limits.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { AI_QUOTA, aiQuotaLimit, consumeAiQuota, isAiQuotaKind } = await import("../src/use-cases/ai-quota.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

check("mọi hạn mức là số nguyên ≥ 0 và Premium ≥ Free", Object.values(AI_QUOTA).every((q) => Number.isInteger(q.free) && Number.isInteger(q.premium) && q.free >= 0 && q.premium >= q.free));
check("search KHÔNG có hạn mức (Alex chốt)", !("search" in AI_QUOTA) && !isAiQuotaKind("search") && !isAiQuotaKind("semantic_search"));
check("isAiQuotaKind chặn tên lạ / tên kế thừa từ Object", isAiQuotaKind("queue_mood") && !isAiQuotaKind("toString") && !isAiQuotaKind("__proto__") && !isAiQuotaKind(""));
check("aiQuotaLimit theo gói", aiQuotaLimit("queue_mood", true) === AI_QUOTA.queue_mood.premium && aiQuotaLimit("queue_mood", false) === AI_QUOTA.queue_mood.free);

const fake = (res) => { const calls = []; return { calls, rpc: async (fn, args) => { calls.push([fn, args]); return res; } }; };
let sb = fake({ data: true, error: null });
check("Premium: gọi RPC consume_ai_quota với kind + hạn mức đúng, được phép", (await consumeAiQuota(sb, "ai_playlist", { premium: true })).ok === true && sb.calls[0][0] === "consume_ai_quota" && sb.calls[0][1].p_kind === "ai_playlist" && sb.calls[0][1].p_limit === AI_QUOTA.ai_playlist.premium);
sb = fake({ data: false, error: null });
const over = await consumeAiQuota(sb, "ai_playlist", { premium: true });
check("RPC trả false → hết hạn mức (reason limit)", over.ok === false && over.reason === "limit");
sb = fake({ data: true, error: null });
const free = await consumeAiQuota(sb, "ai_playlist", { premium: false });
check("Free có hạn mức 0 → từ chối ngay, không gọi RPC", free.ok === false && free.reason === "limit" && sb.calls.length === 0);
sb = fake({ data: null, error: { message: "x" } });
const err = await consumeAiQuota(sb, "queue_mood", { premium: true });
check("RPC lỗi → reason error (không coi là còn lượt)", err.ok === false && err.reason === "error");
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
