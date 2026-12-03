// Chạy: node scripts/test-add-panel-store.mjs (Node >= 22.18)
import { useAddPanel } from "../src/stores/add-panel-store.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const s = () => useAddPanel.getState();

check("ban đầu đóng", s().playlistId === null);
s().open("p1"); check("open(p1)", s().playlistId === "p1");
s().open("p2"); check("mở cho playlist khác → đổi sang p2", s().playlistId === "p2");
s().close(); check("close", s().playlistId === null);
const v = s().version; s().bump(); check("bump tăng version", s().version === v + 1);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
