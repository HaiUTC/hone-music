// Radio tự sinh: chọn nghệ sĩ gốc + màu bìa (thuần). Chạy: node scripts/test-radios.mjs (Node >= 22.18)
import { pickSeeds, radioColor, withLine, RADIO_COLORS } from "../src/use-cases/radios.ts";
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const A = (id, region, songs, name = id) => ({ id, name, region, songs });
const ids = (l) => l.map((a) => a.id).join(",");

const list = [A("a", "global", 2), A("b", "global", 5), A("c", "global", 0), A("d", "vn", 3), A("e", "vn", 1), A("f", "global", 5, "aaa")];
check("xếp theo lượt nghe, rồi số bài, rồi tên; bỏ nghệ sĩ chưa có bài", ids(pickSeeds(list, new Map([["a", 9], ["e", 4]]))) === "a,e,f,b,d", ids(pickSeeds(list, new Map([["a", 9], ["e", 4]]))));
check("một mình một quốc tịch thì không có radio", ids(pickSeeds([A("a", "global", 2), A("b", "global", 1), A("d", "vn", 3)], new Map())) === "a,b");
check("cắt đúng giới hạn", pickSeeds(list, new Map(), 2).length === 2);
check("màu bìa hợp lệ và ổn định theo nghệ sĩ", radioColor("abc") === radioColor("abc") && Object.hasOwn(RADIO_COLORS, radioColor("abc")));
check("dòng With …", withLine(["A", "B", "C", "D"]) === "With A, B, C and more" && withLine([]) === "");

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
