// Chạy: node scripts/test-track-upload.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs"; // track-upload.ts import track-key-access bằng alias "@/"
const { plainText, audioKeyFor, AUDIO_MAX_BYTES, isTrackAudioKey, isTrackCoverKey, ownTrackKeys, parseAudioUpload, parseTrackInput, trackCoverKeyFor } = await import("../src/use-cases/track-upload.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const id = "11111111-1111-1111-1111-111111111111", other = "22222222-2222-2222-2222-222222222222", art = "33333333-3333-3333-3333-333333333333";

// plainText: font lạ → chữ thường
check("plainText: chữ đậm / nghiêng / thảo / sans", ["𝐒𝐨𝐧𝐠 𝐍𝐚𝐦𝐞", "𝓢𝓸𝓷𝓰 𝓝𝓪𝓶𝓮", "𝗦𝗼𝗻𝗴 𝗡𝗮𝗺𝗲", "𝘚𝘰𝘯𝘨 𝘕𝘢𝘮𝘦", "𝕊𝕠𝕟𝕘 ℕ𝕒𝕞𝕖", "𝚂𝚘𝚗𝚐 𝙽𝚊𝚖𝚎"].every((s) => plainText(s) === "Song Name"));
check("plainText: fullwidth, chữ trong vòng tròn", plainText("ＦＵＬＬ ｓｏｎｇ") === "FULL song" && plainText("Ⓒⓘⓡⓒⓛⓔⓓ") === "Circled");
check("plainText: small caps → chữ thường", plainText("ᴄᴀʀᴀᴍᴇʟ ᴅᴀɴꜱᴇ") === "caramel danse");
check("plainText: chữ đậm có dấu tiếng Việt gộp về dạng dựng sẵn", plainText("𝐓𝐡𝐢\u0301𝐜𝐡") === "Thích" && plainText("𝐌𝐮̛𝐨̛𝐧𝐠") === "Mương");
check("plainText: tiếng Việt NFD → NFC, giữ nguyên chữ thường", plainText("Mùa mưa ấy".normalize("NFD")) === "Mùa mưa ấy" && plainText("Đông kiếm em") === "Đông kiếm em");
check("plainText: gọn khoảng trắng, giữ dấu câu / ký tự khác", plainText("  A   B\t\nC  ") === "A B C" && plainText("Mưa — Em (Remix) ♪ 「日本語」") === "Mưa — Em (Remix) ♪ 「日本語」");
check("plainText: chuỗi rỗng / chỉ khoảng trắng", plainText("") === "" && plainText("  \n ") === "");
check("parseTrackInput: tên font lạ được lưu thành chữ thường", parseTrackInput(id, { title: "𝐒𝐨𝐧𝐠 𝐍𝐚𝐦𝐞", artistId: art, audioKey: `tracks/${id}/${"a".repeat(8)}-aaaa-aaaa-aaaa-${"a".repeat(12)}.mp3`, duration: 100, lyrics: "" }, true).value?.title === "Song Name");

// ownTrackKeys
check("ownTrackKeys: giữ key trong tracks/<id>/", ownTrackKeys(id, [`tracks/${id}/a.mp3`, `tracks/${id}/b.webp`]).length === 2);
check("ownTrackKeys: bỏ link ngoài, null, undefined", ownTrackKeys(id, ["https://www.soundhelix.com/x.mp3", null, undefined]).length === 0);
check("ownTrackKeys: bỏ key bài khác / thư mục khác / không có dấu /", ownTrackKeys(id, [`tracks/${other}/a.mp3`, "covers/playlists/x/y.webp", "artists/x/y.webp", `tracks/${id}`]).length === 0);
check("ownTrackKeys: bỏ path traversal", ownTrackKeys(id, [`tracks/${id}/../${other}/a.mp3`]).length === 0);

// upload audio
check("mp3 / m4a hợp lệ", !("error" in parseAudioUpload("audio/mpeg", 1000)) && !("error" in parseAudioUpload("audio/mp4", 1000)));
check("wav / ogg / flac / ảnh / rỗng bị từ chối", ["audio/wav", "audio/ogg", "audio/flac", "image/png", "", undefined].every((t) => "error" in parseAudioUpload(t, 1000)));
check("quá 15 MB bị từ chối, đúng 15 MB được", "error" in parseAudioUpload("audio/mpeg", AUDIO_MAX_BYTES + 1) && !("error" in parseAudioUpload("audio/mpeg", AUDIO_MAX_BYTES)));
check("size 0 / âm / không nguyên / không phải số bị từ chối", [0, -1, 1.5, "10", null].every((n) => "error" in parseAudioUpload("audio/mpeg", n)));
check("đuôi theo loại file", parseAudioUpload("audio/mpeg", 5).ext === "mp3" && parseAudioUpload("audio/mp4", 5).ext === "m4a");

// key
const ak = audioKeyFor(id, "mp3"), ck = trackCoverKeyFor(id, "webp");
check("key audio / cover hợp lệ đúng loại, đúng bài", isTrackAudioKey(id, ak) && isTrackCoverKey(id, ck) && ak.startsWith(`tracks/${id}/`));
check("audio key không lẫn với cover key, bài khác bị từ chối", !isTrackCoverKey(id, ak) && !isTrackAudioKey(id, ck) && !isTrackAudioKey(other, ak));
check("key lạ / traversal / đuôi sai / không phải chuỗi bị từ chối", [`tracks/${id}/../x.mp3`, `tracks/${id}/abc.mp3`, `tracks/${id}/${crypto.randomUUID()}.exe`, null, 5].every((k) => !isTrackAudioKey(id, k)));
check("mỗi lần cấp key khác nhau (file cache vĩnh viễn, không ghi đè)", audioKeyFor(id, "mp3") !== audioKeyFor(id, "mp3"));

// parseTrackInput
const base = { title: "  Song  ", artistId: art, audioKey: ak, duration: 200, lyrics: "" };
let r = parseTrackInput(id, base, true);
check("tạo hợp lệ: cắt tên, lyric rỗng → null cả nguồn", r.value?.title === "Song" && r.value.lyrics === null && r.value.lyrics_source === null && r.value.audio_key === ak && r.value.duration === 200 && !("cover_key" in r.value));
check("tên rỗng / > 150 ký tự bị từ chối", "error" in parseTrackInput(id, { ...base, title: "  " }, true) && "error" in parseTrackInput(id, { ...base, title: "a".repeat(151) }, true));
check("thiếu / sai artistId bị từ chối", ["", "nope", undefined].every((artistId) => "error" in parseTrackInput(id, { ...base, artistId }, true)));
check("tạo mới mà thiếu file nhạc bị từ chối; sửa không gửi file thì được (giữ nguyên)", "error" in parseTrackInput(id, { ...base, audioKey: undefined }, true) && !("error" in parseTrackInput(id, { ...base, audioKey: undefined, duration: undefined }, false)));
check("sửa không gửi file → không có audio_key / duration trong thay đổi", !("audio_key" in parseTrackInput(id, { ...base, audioKey: undefined, duration: undefined }, false).value));
check("audio key của bài khác / link ngoài bị từ chối", "error" in parseTrackInput(id, { ...base, audioKey: audioKeyFor(other, "mp3") }, true) && "error" in parseTrackInput(id, { ...base, audioKey: "https://x.com/a.mp3" }, true));
check("thời lượng 0 / âm / thập phân / quá 4 giờ bị từ chối", [0, -3, 1.5, 4 * 3600 + 1, undefined].every((duration) => "error" in parseTrackInput(id, { ...base, duration }, true)));
check("cover: key hợp lệ nhận, key lạ từ chối, null = gỡ, undefined = giữ", parseTrackInput(id, { ...base, coverKey: ck }, true).value.cover_key === ck && "error" in parseTrackInput(id, { ...base, coverKey: `tracks/${other}/${crypto.randomUUID()}.webp` }, true) && parseTrackInput(id, { ...base, coverKey: null }, false).value.cover_key === null);
r = parseTrackInput(id, { ...base, lyrics: "[00:01.00]hi\r\n[00:02.00]yo  ", lyricsSource: "lrclib" }, true);
check("lyric: chuẩn hoá xuống dòng, cắt khoảng trắng, giữ nguồn lrclib", r.value.lyrics === "[00:01.00]hi\n[00:02.00]yo" && r.value.lyrics_source === "lrclib");
check("lyric có chữ mà nguồn thiếu / lạ → manual", ["manual", undefined, "suno", "evil"].every((s) => parseTrackInput(id, { ...base, lyrics: "la la", lyricsSource: s }, true).value.lyrics_source === (s === "lrclib" ? "lrclib" : "manual")));
check("lyric > 50 KB bị từ chối, đúng 51200 ký tự được", "error" in parseTrackInput(id, { ...base, lyrics: "a".repeat(51201) }, true) && !("error" in parseTrackInput(id, { ...base, lyrics: "a".repeat(51200) }, true)));

// ── Premium: key + access
const pk = audioKeyFor(id, "mp3", "premium"), pm4 = audioKeyFor(id, "m4a", "premium");
check("audioKeyFor premium → premium/tracks/<id>/…; mặc định vẫn là free", pk.startsWith(`premium/tracks/${id}/`) && pm4.endsWith(".m4a") && audioKeyFor(id, "mp3").startsWith(`tracks/${id}/`) && audioKeyFor(id, "mp3", "free").startsWith(`tracks/${id}/`));
check("isTrackAudioKey nhận cả key premium (đúng bài) nhưng không nhận bài khác / cover", isTrackAudioKey(id, pk) && isTrackAudioKey(id, pm4) && !isTrackAudioKey(other, pk) && !isTrackCoverKey(id, pk));
check("ảnh bìa luôn ở tracks/<id>/ (public), không bao giờ premium", trackCoverKeyFor(id, "webp").startsWith(`tracks/${id}/`));
check("ownTrackKeys: key premium của đúng bài được xoá; bài khác / traversal thì không", ownTrackKeys(id, [pk, ak]).length === 2 && ownTrackKeys(id, [audioKeyFor(other, "mp3", "premium"), `premium/tracks/${id}/../${other}/x.mp3`, `premium/${id}/x.mp3`]).length === 0);
const pbase = { title: "Song", artistId: art, audioKey: pk, duration: 200, lyrics: "", access: "premium" };
r = parseTrackInput(id, pbase, true);
check("tạo premium hợp lệ: key premium + access premium → access=premium trong thay đổi", r.value?.access === "premium" && r.value.audio_key === pk);
r = parseTrackInput(id, base, true);
check("không gửi access → free; key free → access=free", r.value?.access === "free");
check("KHOÁ LỖ HỔNG: xin key free rồi khai access=premium → từ chối", "error" in parseTrackInput(id, { ...base, access: "premium" }, true));
check("KHOÁ LỖ HỔNG: key premium mà access=free / thiếu access → từ chối", "error" in parseTrackInput(id, { ...pbase, access: "free" }, true) && "error" in parseTrackInput(id, { ...pbase, access: undefined }, true));
check("access lạ → từ chối", ["Premium", "paid", "", null, 5].every((a) => "error" in parseTrackInput(id, { ...pbase, access: a }, true)));
check("link ngoài không thể Premium (cũng không phải key do mình cấp)", "error" in parseTrackInput(id, { ...pbase, audioKey: "https://x.com/a.mp3" }, true));
check("key premium của bài khác → từ chối", "error" in parseTrackInput(id, { ...pbase, audioKey: audioKeyFor(other, "mp3", "premium") }, true));
check("sửa KHÔNG gửi file: access bị bỏ qua (đổi access của file đã lưu phải qua setTrackAccess)", !("access" in parseTrackInput(id, { ...base, audioKey: undefined, duration: undefined, access: "premium" }, false).value));
check("sửa có file mới premium → access=premium đi cùng audio_key", parseTrackInput(id, pbase, false).value.access === "premium");
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
