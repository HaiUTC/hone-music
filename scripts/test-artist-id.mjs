// Chạy: node scripts/test-artist-id.mjs (Node >= 22.18)
import { artistIdFromHref } from "../src/use-cases/artist-id.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const id = "0b6c1e4a-1111-4222-8333-444455556666";

check("/artist/<uuid> → id", artistIdFromHref(`/artist/${id}`) === id);
check("hoa / thường đều nhận", artistIdFromHref(`/artist/${id.toUpperCase()}`) === id.toUpperCase());
check("/user/<id> (bài Suno) → null", artistIdFromHref(`/user/${id}`) === null);
check("không phải uuid / thừa đuôi / thừa query → null", [`/artist/abc`, `/artist/${id}/x`, `/artist/${id}?a=1`, `/artist/`, "/artist", `artist/${id}`, `https://evil.com/artist/${id}`].every((h) => artistIdFromHref(h) === null));
check("rỗng / null / undefined → null", artistIdFromHref("") === null && artistIdFromHref(null) === null && artistIdFromHref(undefined) === null);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
