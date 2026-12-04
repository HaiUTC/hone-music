// Cột phải của player: lyric / queue chỉ mở một cái. Chạy: node scripts/test-right-panel-store.mjs (Node >= 22.18)
import { useRightPanel } from "../src/stores/right-panel-store.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const s = () => useRightPanel.getState();

check("mặc định đóng", s().panel === null);
s().toggle("lyrics"); check("toggle lyrics → mở lyrics", s().panel === "lyrics");
s().toggle("now-playing"); check("toggle now-playing khi lyrics đang mở → chuyển sang now-playing", s().panel === "now-playing");
s().toggle("queue"); check("từ now-playing sang queue (nút 'Open queue')", s().panel === "queue");
s().toggle("lyrics"); s().toggle("queue"); check("toggle queue khi lyrics đang mở → chuyển sang queue (không mở cả hai)", s().panel === "queue");
s().toggle("queue"); check("toggle lại cùng panel → đóng", s().panel === null);
s().toggle("lyrics"); s().close(); check("close → đóng", s().panel === null);

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
