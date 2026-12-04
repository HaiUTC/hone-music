// Chạy: node scripts/test-artist-input.mjs (Node >= 22.18)
import { parseArtistInput } from "../src/use-cases/artist-input.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const ok = (i) => parseArtistInput(i).value;
check("cắt khoảng trắng tên + bio", JSON.stringify(ok({ name: "  Demo  ", bio: "  hi " })) === '{"name":"Demo","bio":"hi"}');
check("bio rỗng / chỉ khoảng trắng → null", ok({ name: "A", bio: "   " }).bio === null);
check("tên rỗng / chỉ khoảng trắng bị từ chối", ["", "   "].every((name) => "error" in parseArtistInput({ name, bio: "" })));
check("tên 100 ký tự được, 101 bị từ chối", !("error" in parseArtistInput({ name: "a".repeat(100), bio: "" })) && "error" in parseArtistInput({ name: "a".repeat(101), bio: "" }));
check("bio 1000 ký tự được, 1001 bị từ chối", !("error" in parseArtistInput({ name: "A", bio: "b".repeat(1000) })) && "error" in parseArtistInput({ name: "A", bio: "b".repeat(1001) }));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
