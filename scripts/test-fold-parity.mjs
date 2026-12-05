// fold() phía TS phải khớp danh sách kỳ vọng của SQL fold_text() (cùng bảng ở scripts/lib/fold-cases.mjs; test-search-db chạy lại bảng này trên Postgres thật).
// Chạy: node scripts/test-fold-parity.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { FOLD_CASES } from "./lib/fold-cases.mjs";
const { fold } = await import("../src/use-cases/filter-options.ts");
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));

for (const [input, want] of FOLD_CASES) {
  const got = fold(input);
  check(`fold(${JSON.stringify(input)}) = ${JSON.stringify(want)}`, got === want, JSON.stringify(got));
}
check("idempotent: fold(fold(x)) = fold(x)", FOLD_CASES.every(([i]) => fold(fold(i)) === fold(i)));
check("NFC và NFD cho cùng kết quả", fold("Sơn Tùng".normalize("NFC")) === fold("Sơn Tùng".normalize("NFD")));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
