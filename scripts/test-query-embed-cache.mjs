// Cache embedding câu truy vấn (hit / miss / hết hạn / theo model / đồng thời / lỗi). Chạy: node scripts/test-query-embed-cache.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { createQueryEmbedCache } = await import("../src/use-cases/query-embed-cache.ts");
const { QUERY_CACHE_TTL_MS } = await import("../src/use-cases/ai-constants.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
let t = 1000;
const mk = (o = {}) => createQueryEmbedCache({ now: () => t, ...o });

let c = mk();
check("miss khi chưa có", c.get("m", "x") === null);
c.set("m", "x", [1, 2]);
check("hit sau khi set", c.get("m", "x")?.join() === "1,2");
check("hit không phân biệt hoa thường / khoảng trắng", c.get("m", "  X ")?.join() === "1,2");
check("khác model → miss", c.get("m2", "x") === null);
check("TTL mặc định = 10 phút", QUERY_CACHE_TTL_MS === 10 * 60 * 1000);
t += QUERY_CACHE_TTL_MS - 1;
check("trước hạn 1ms vẫn hit", c.get("m", "x") !== null);
t += 1;
check("đúng hạn → hết hạn, bị xoá", c.get("m", "x") === null && c.size() === 0);

c = mk({ max: 2 });
c.set("m", "a", [1]); c.set("m", "b", [2]); c.set("m", "c", [3]);
check("đầy → bỏ cái cũ nhất", c.get("m", "a") === null && c.get("m", "b") !== null && c.get("m", "c") !== null && c.size() === 2);

c = mk();
let calls = 0;
const compute = async () => { calls++; await new Promise((r) => setTimeout(r, 10)); return [calls]; };
const [v1, v2] = await Promise.all([c.getOrCompute("m", "q", compute), c.getOrCompute("m", "q", compute)]);
check("hai lượt đồng thời cùng câu chỉ gọi compute 1 lần", calls === 1 && v1.join() === v2.join());
await c.getOrCompute("m", "q", compute);
check("lượt sau lấy từ cache, không gọi lại", calls === 1);
await c.getOrCompute("m", "other", compute);
check("câu khác → gọi compute", calls === 2);

c = mk();
let fail = true, n = 0;
const flaky = async () => { n++; if (fail) throw new Error("boom"); return [9]; };
await c.getOrCompute("m", "z", flaky).catch(() => {});
check("lỗi không bị cache", c.get("m", "z") === null);
fail = false;
check("lần sau thử lại được và thành công", (await c.getOrCompute("m", "z", flaky)).join() === "9" && n === 2);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
