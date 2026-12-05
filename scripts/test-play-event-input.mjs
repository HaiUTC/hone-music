// Parse + validate payload của POST /api/events. Chạy: node scripts/test-play-event-input.mjs (Node >= 22.18)
import { MAX_PLAYED_MS, parseEventInput, parsePlayInput, parseShareVisitInput } from "../src/use-cases/play-event-input.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const U1 = "0b6c1e4a-1111-4222-8333-444455556666", U2 = "1c7d2f5b-2222-4333-8444-555566667777", U3 = "2d8e3a6c-3333-4444-8555-666677778888";
const play = (o = {}) => ({ type: "play", sessionId: U1, trackId: U2, playedMs: 61000, completed: false, ...o });
const share = (o = {}) => ({ type: "share_visit", entity: "track", id: U2, sharerId: U3, ...o });

// ── play
const ok = parseEventInput(play());
check("play hợp lệ → parse đủ trường, thiếu source = other / null", ok?.type === "play" && ok.playedMs === 61000 && ok.sourceType === "other" && ok.sourceId === null, JSON.stringify(ok));
check("play đủ source playlist + id", parseEventInput(play({ sourceType: "playlist", sourceId: U3 }))?.sourceId === U3);
check("sourceId bị bỏ nếu sourceType không phải playlist / artist", parseEventInput(play({ sourceType: "search", sourceId: U3 }))?.sourceId === null);
check("sourceId = null tường minh vẫn hợp lệ", parseEventInput(play({ sourceType: "artist", sourceId: null }))?.sourceId === null);
check("mọi source_type trong whitelist được nhận", ["playlist", "artist", "liked", "search", "queue", "other"].every((t) => parsePlayInput(play({ sourceType: t }))?.sourceType === t));
check("source_type lạ → null", parsePlayInput(play({ sourceType: "podcast" })) === null && parsePlayInput(play({ sourceType: "" })) === null && parsePlayInput(play({ sourceType: null })) === null && parsePlayInput(play({ sourceType: 5 })) === null);
check("uuid sai (session / track / source) → null", ["sessionId", "trackId"].every((k) => parsePlayInput(play({ [k]: "not-a-uuid" })) === null) && parsePlayInput(play({ sourceType: "playlist", sourceId: "zzz" })) === null);
check("uuid thừa đuôi / có khoảng trắng → null", parsePlayInput(play({ trackId: U2 + "x" })) === null && parsePlayInput(play({ trackId: ` ${U2}` })) === null);
check("uuid hoa vẫn nhận", parsePlayInput(play({ trackId: U2.toUpperCase() }))?.trackId === U2.toUpperCase());
check("playedMs âm → null", parsePlayInput(play({ playedMs: -1 })) === null);
check("playedMs quá lớn (> 4 giờ) → null, đúng ngưỡng → ok", parsePlayInput(play({ playedMs: MAX_PLAYED_MS + 1 })) === null && parsePlayInput(play({ playedMs: MAX_PLAYED_MS }))?.playedMs === MAX_PLAYED_MS);
check("playedMs = 0 hợp lệ ở tầng validate (server tự bỏ < 2s)", parsePlayInput(play({ playedMs: 0 }))?.playedMs === 0);
check("playedMs không phải số nguyên hữu hạn → null", [1.5, NaN, Infinity, -Infinity, "61000", null, undefined, true, [61000]].every((v) => parsePlayInput(play({ playedMs: v })) === null));
check("completed không phải boolean → null", ["true", 1, 0, null, undefined].every((v) => parsePlayInput(play({ completed: v })) === null));
check("thiếu trường bắt buộc → null", ["sessionId", "trackId", "playedMs", "completed"].every((k) => { const o = play(); delete o[k]; return parsePlayInput(o) === null; }));
check("không phải object (null, mảng, chuỗi, số, undefined) → null", [null, [], "play", 5, undefined, true].every((v) => parseEventInput(v) === null && parsePlayInput(v) === null && parseShareVisitInput(v) === null));
check("type thiếu / lạ → null", parseEventInput({ ...play(), type: undefined }) === null && parseEventInput(play({ type: "click" })) === null && parseEventInput(play({ type: "PLAY" })) === null);
check("trường thừa bị bỏ (không lọt vào kết quả)", !("userId" in parseEventInput(play({ userId: U3 }))));

// ── share_visit
const sv = parseEventInput(share());
check("share_visit hợp lệ", sv?.type === "share_visit" && sv.entity === "track" && sv.id === U2 && sv.sharerId === U3, JSON.stringify(sv));
check("mọi entity track / artist / playlist được nhận", ["track", "artist", "playlist"].every((t) => parseShareVisitInput(share({ entity: t }))?.entity === t));
check("entity lạ → null", parseShareVisitInput(share({ entity: "user" })) === null && parseShareVisitInput(share({ entity: 1 })) === null && parseShareVisitInput(share({ entity: undefined })) === null);
check("id / sharerId sai hoặc thiếu → null", parseShareVisitInput(share({ id: "x" })) === null && parseShareVisitInput(share({ sharerId: "x" })) === null && parseShareVisitInput(share({ sharerId: undefined })) === null && parseShareVisitInput(share({ sharerId: null })) === null);

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
