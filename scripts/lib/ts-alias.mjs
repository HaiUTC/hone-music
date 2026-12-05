// `import "./lib/ts-alias.mjs"` ở đầu script rồi `await import("../src/....ts")` để nạp code TS dùng alias "@/".
import { register } from "node:module";

register("./ts-alias-hooks.mjs", import.meta.url);
