// Bộ tách JSON chịu lỗi cho câu trả lời của LLM. Chạy: node scripts/test-ai-json.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { parseJsonLoose } = await import("../src/use-cases/ai-json.ts");
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const val = (t) => { const r = parseJsonLoose(t); return r.ok ? JSON.stringify(r.value) : "FAIL"; };

check("JSON thuần", val('{"a":1,"b":[1,2]}') === '{"a":1,"b":[1,2]}');
check("bọc code fence ```json", val('```json\n{"a":1}\n```') === '{"a":1}');
check("bọc code fence không ghi ngôn ngữ", val('```\n{"a":1}\n```') === '{"a":1}');
check("có lời dẫn trước + lời kết sau", val('Here is the result:\n{"a":1}\nHope this helps!') === '{"a":1}');
check("dấu phẩy thừa trước } và ]", val('{"a":[1,2,],"b":2,}') === '{"a":[1,2],"b":2}');
check("dấu phẩy trong chuỗi không bị xoá", val('{"a":"x, }"}') === '{"a":"x, }"}');
check("ngoặc nhọn trong chuỗi không làm lệch việc đếm ngoặc", val('noise {"a":"}{","b":1} tail {"c":2}') === '{"a":"}{","b":1}');
check("chuỗi có \\\" thoát", val('{"a":"say \\"hi\\" }"} x') === '{"a":"say \\"hi\\" }"}');
check("khối <think> bị bỏ", val('<think>maybe {"x":0}</think>{"a":1}') === '{"a":1}');
check("BOM đầu chuỗi", val('﻿{"a":1}') === '{"a":1}');
check("mảng ở gốc vẫn parse (validate quyết định có dùng không)", val('[{"a":1}]') === '[{"a":1}]');
check("lồng nhau + xuống dòng", val('{\n "a": {"b": [1, {"c": 2}]},\n "d": "e"\n}') === '{"a":{"b":[1,{"c":2}]},"d":"e"}');
check("tiếng Việt có dấu giữ nguyên", val('{"summary":"Bài buồn về mưa"}') === '{"summary":"Bài buồn về mưa"}');
check("không có JSON → ok:false", parseJsonLoose("sorry, I cannot").ok === false);
check("rỗng → ok:false", parseJsonLoose("").ok === false);
check("JSON cụt (thiếu }) → ok:false, không ném lỗi", parseJsonLoose('{"a":1,"b":').ok === false);
check("không thể sửa (dấu nháy đơn) → ok:false", parseJsonLoose("{'a':1}").ok === false);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
