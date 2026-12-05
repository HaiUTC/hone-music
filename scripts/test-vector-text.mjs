// Vector ↔ chuỗi. Chạy: node scripts/test-vector-text.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { parseVector, toVectorLiteral } = await import("../src/use-cases/recommend/vector-text.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const j = JSON.stringify;

check("chuỗi PostgREST '[0.1,0.2,-3]' → mảng số", j(parseVector("[0.1,0.2,-3]")) === j([0.1, 0.2, -3]));
check("khoảng trắng / số khoa học được nhận", j(parseVector(" [ 1 , 2e-3 , 3 ] ")) === j([1, 0.002, 3]));
check("mảng số hợp lệ được giữ nguyên", j(parseVector([1, 2])) === j([1, 2]));
check("rỗng / thiếu ngoặc / sai kiểu → null", ["", "[]", "1,2,3", "[1,2", "1,2]", null, undefined, 5, {}].every((v) => parseVector(v) === null));
check("phần tử không phải số hữu hạn → null (không đoán)", ["[1,abc]", "[1,,2]", "[1,NaN]", "[1,Infinity]"].every((v) => parseVector(v) === null) && parseVector([1, NaN]) === null && parseVector([1, "2"]) === null);
check("toVectorLiteral ↔ parseVector khứ hồi", j(parseVector(toVectorLiteral([0.25, -1, 3]))) === j([0.25, -1, 3]) && toVectorLiteral([1, 2]) === "[1,2]");
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
