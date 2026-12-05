// Chạy: node scripts/test-track-src.mjs (Node >= 22.18). Thuần logic, không mạng.
import { streamPath, trackSrc } from "../src/use-cases/track-src.ts";
import { parseSnapshot } from "../src/use-cases/playback-snapshot.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const id = "11111111-1111-4111-8111-111111111111";
// giống mediaUrl của src/infra/media: URL tuyệt đối giữ nguyên, key → R2_PUBLIC_URL/key, không có key → null
const resolve = (key) => (!key ? null : /^https?:\/\//.test(key) ? key : `https://pub.example.dev/${key}`);

check("premium → /api/stream/<id> (bỏ qua audio_key)", trackSrc({ id, audio_key: `premium/tracks/${id}/a.mp3`, access: "premium" }, resolve) === `/api/stream/${id}` && streamPath(id) === `/api/stream/${id}`);
check("premium không lộ URL bucket / key trong src", !trackSrc({ id, audio_key: `premium/tracks/${id}/a.mp3`, access: "premium" }, resolve).includes("premium/tracks"));
check("free → URL công khai", trackSrc({ id, audio_key: `tracks/${id}/a.mp3`, access: "free" }, resolve) === `https://pub.example.dev/tracks/${id}/a.mp3`);
check("thiếu access (chưa chạy 0009) → như free", trackSrc({ id, audio_key: `tracks/${id}/a.mp3` }, resolve) === `https://pub.example.dev/tracks/${id}/a.mp3` && trackSrc({ id, audio_key: "tracks/x.mp3", access: null }, resolve) === "https://pub.example.dev/tracks/x.mp3");
check("free: link ngoài giữ nguyên", trackSrc({ id, audio_key: "https://www.soundhelix.com/x.mp3", access: "free" }, resolve) === "https://www.soundhelix.com/x.mp3");
check("free: chưa có file / chưa cấu hình R2_PUBLIC_URL → '' (như cũ)", trackSrc({ id, audio_key: null, access: "free" }, resolve) === "" && trackSrc({ id, audio_key: "tracks/x.mp3", access: "free" }, () => null) === "");
check("access lạ → không phải premium: đi đường free", trackSrc({ id, audio_key: "tracks/x.mp3", access: "Premium" }, resolve) === "https://pub.example.dev/tracks/x.mp3");

// src premium không rỗng nên snapshot hàng đợi (IndexedDB) vẫn hợp lệ
const snap = parseSnapshot({ queue: [{ id, title: "t", artist: "a", artistHref: "/artist/x", cover: null, src: trackSrc({ id, audio_key: `premium/tracks/${id}/a.mp3`, access: "premium" }, resolve) }], index: 0, time: 0, volume: 1, shuffle: false, repeat: "off" });
check("parseSnapshot chấp nhận bài premium (src không rỗng)", snap !== null && snap.queue[0].src === `/api/stream/${id}`);

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
