// Kiểm body của /api/admin/ai/reindex. Chạy: node scripts/test-reindex-input.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { parseReindexBody, REINDEX_DEFAULT_LIMIT, REINDEX_MAX_LIMIT } = await import("../src/use-cases/reindex-input.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const id = "0b9f4c1e-8c3a-4d52-9a17-3f2f6f0a1b2c";
const j = JSON.stringify;

check("một bài: trackId hợp lệ → force mặc định true", j(parseReindexBody({ trackId: id })) === j({ trackId: id, force: true }));
check("một bài: force:false được giữ", parseReindexBody({ trackId: id, force: false }).force === false);
check("trackId chữ hoa → hạ chữ thường", parseReindexBody({ trackId: id.toUpperCase() }).trackId === id);
check("trackId sai (không phải uuid / số / rỗng) → null", parseReindexBody({ trackId: "abc" }) === null && parseReindexBody({ trackId: 5 }) === null && parseReindexBody({ trackId: "" }) === null);
check("vừa trackId vừa all → null (tránh nhầm lẫn)", parseReindexBody({ trackId: id, all: true }) === null);
check("all:true → limit mặc định", j(parseReindexBody({ all: true })) === j({ all: true, limit: REINDEX_DEFAULT_LIMIT }));
check("all: limit bị kẹp trong 1..tối đa", parseReindexBody({ all: true, limit: 9999 }).limit === REINDEX_MAX_LIMIT && parseReindexBody({ all: true, limit: 0 }).limit === 1 && parseReindexBody({ all: true, limit: -3 }).limit === 1 && parseReindexBody({ all: true, limit: 2.9 }).limit === 2);
check("all: limit rác → mặc định", parseReindexBody({ all: true, limit: "10" }).limit === REINDEX_DEFAULT_LIMIT && parseReindexBody({ all: true, limit: NaN }).limit === REINDEX_DEFAULT_LIMIT);
check("all không phải true đúng nghĩa → null", parseReindexBody({ all: "true" }) === null && parseReindexBody({ all: 1 }) === null && parseReindexBody({ all: false }) === null);
check("body không phải object / rỗng → null", [null, undefined, "x", 5, [], [id], {}].every((b) => parseReindexBody(b) === null));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
