// Link chia sẻ + ?ref=. Chạy: node scripts/test-share-link.mjs (Node >= 22.18)
import { SHARE_COPIED, isShareAbort, parseShareRef, shareText, shareUrl, sharePath, shouldShareNatively } from "../src/use-cases/share-link.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const ID = "0b6c1e4a-1111-4222-8333-444455556666", ME = "1c7d2f5b-2222-4333-8444-555566667777";
const O = "https://hone.example";

check("URL bài hát có ?ref", shareUrl("track", ID, O, ME) === `${O}/track/${ID}?ref=${ME}`, shareUrl("track", ID, O, ME));
check("URL nghệ sĩ có ?ref", shareUrl("artist", ID, O, ME) === `${O}/artist/${ID}?ref=${ME}`);
check("URL playlist có ?ref", shareUrl("playlist", ID, O, ME) === `${O}/playlist/${ID}?ref=${ME}`);
check("origin có dấu / cuối → không bị // ", shareUrl("track", ID, `${O}/`, ME) === `${O}/track/${ID}?ref=${ME}`);
check("chưa đăng nhập / sharer rác → link thường, không ref", [null, undefined, "", "x", "<script>"].every((s) => shareUrl("track", ID, O, s) === `${O}/track/${ID}`));
check("sharer hoa → ref chữ thường", shareUrl("track", ID, O, ME.toUpperCase()) === `${O}/track/${ID}?ref=${ME}`);
check("sharePath", sharePath("playlist", ID) === `/playlist/${ID}`);

check("parseShareRef: chuỗi ?ref=<uuid>", parseShareRef(`?ref=${ME}`) === ME);
check("parseShareRef: có tham số khác", parseShareRef(`?a=1&ref=${ME}&b=2`) === ME);
check("parseShareRef: URLSearchParams", parseShareRef(new URLSearchParams({ ref: ME })) === ME);
check("parseShareRef: uuid hoa → chữ thường", parseShareRef(`?ref=${ME.toUpperCase()}`) === ME);
check("parseShareRef: rác / thiếu / rỗng → null", ["?ref=abc", "?ref=", "?ref=" + ME + "x", "?ref=%00", "?x=1", "", "?"].every((s) => parseShareRef(s) === null));
check("parseShareRef: null / undefined → null", parseShareRef(null) === null && parseShareRef(undefined) === null);
check("parseShareRef: không nhận tham số tên khác (r=, REF=)", parseShareRef(`?r=${ME}`) === null && parseShareRef(`?REF=${ME}`) === null);
check("vòng tròn: shareUrl → parseShareRef lấy lại đúng id", parseShareRef(new URL(shareUrl("track", ID, O, ME)).searchParams) === ME);

check("shareText track / artist / playlist", shareText("track", " Hello ") === 'Listen to "Hello" on Rhythm' && shareText("artist", "Ann") === "Listen to Ann on Rhythm" && shareText("playlist", "Mix") === 'Check out the playlist "Mix" on Rhythm');
check("native chỉ khi có navigator.share VÀ cảm ứng", shouldShareNatively({ canShare: true, coarsePointer: true }) === true);
check("máy tính (có share nhưng chuột) → copy", shouldShareNatively({ canShare: true, coarsePointer: false }) === false);
check("cảm ứng nhưng không có share → copy", shouldShareNatively({ canShare: false, coarsePointer: true }) === false);
check("không có gì → copy", shouldShareNatively({ canShare: false, coarsePointer: false }) === false);
check("AbortError (huỷ hộp thoại) → im lặng", isShareAbort(new DOMException("x", "AbortError")) && isShareAbort({ name: "AbortError" }));
check("lỗi khác không bị coi là huỷ", !isShareAbort(new Error("boom")) && !isShareAbort(new DOMException("x", "NotAllowedError")) && !isShareAbort(null) && !isShareAbort("AbortError") && !isShareAbort(undefined));
check("chữ toast giữ nguyên chữ cũ của playlist", SHARE_COPIED === "Link copied to clipboard");

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
