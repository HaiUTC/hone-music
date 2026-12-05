// Chia lời thành đoạn gối nhau để nhúng vector. Chạy: node scripts/test-lyric-chunks.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { chunkLyrics, lyricLines, lyricText } = await import("../src/use-cases/lyric-chunks.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const N = (n, f = (i) => `line ${i}`) => Array.from({ length: n }, (_, i) => f(i + 1)).join("\n");

check("lyric rỗng / null / chỉ khoảng trắng → không đoạn nào", chunkLyrics("").length === 0 && chunkLyrics(null).length === 0 && chunkLyrics(undefined).length === 0 && chunkLyrics("  \n \n").length === 0);
check("bỏ mốc thời gian LRC, thẻ meta, thẻ từng-từ", lyricLines("[ti:Bài]\n[ar:Vũ]\n[00:01.00] <00:01.00>Hello <00:01.50>world\n[00:05.00]Second").join("|") === "Hello world|Second", lyricLines("[ti:Bài]\n[00:01.00] <00:01.00>Hello <00:01.50>world\n[00:05.00]Second").join("|"));
check("LRC không theo thứ tự → sắp theo thời gian", lyricLines("[00:09.00]b\n[00:01.00]a").join("|") === "a|b");
check("bỏ dòng rỗng, dòng thẻ section [Chorus] / (Chorus)", lyricLines("a\n\n[Chorus]\n(Chorus)\nb").join("|") === "a|b");
check("bỏ dòng lặp liền kề, giữ dòng lặp cách quãng", lyricLines("a\na\nb\na").join("|") === "a|b|a");
check("ít dòng (< 3) → 1 đoạn duy nhất", chunkLyrics("một\nhai").length === 1 && chunkLyrics("một\nhai")[0] === "một\nhai");
check("5 dòng → 1 đoạn", chunkLyrics(N(5)).length === 1);
check("đoạn 5 dòng gối 1 dòng: 9 dòng → [1-5] [5-9]", (() => { const c = chunkLyrics(N(9)); return c.length === 2 && c[0] === N(5) && c[1].split("\n")[0] === "line 5" && c[1].split("\n").length === 5; })());
check("đoạn cuối quá ngắn được nối vào đoạn trước (tối đa 6 dòng)", (() => { const c = chunkLyrics(N(10)); return c.length === 2 && c[1].split("\n").length === 6 && c[1].endsWith("line 10"); })());
check("mọi dòng đều nằm trong ít nhất 1 đoạn (không rơi mất dòng)", [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 17, 20].every((n) => { const all = chunkLyrics(N(n)).join("\n"); return Array.from({ length: n }, (_, i) => `line ${i + 1}`).every((l) => all.includes(l)); }));
check("mỗi đoạn 2–6 dòng", [3, 6, 7, 10, 11, 12, 13, 30].every((n) => chunkLyrics(N(n)).every((c) => c.split("\n").length >= 2 && c.split("\n").length <= 6)));
check("tối đa 60 đoạn", chunkLyrics(N(1000)).length === 60 && chunkLyrics(N(1000), 5).length === 5);
check("đoạn trùng chữ (điệp khúc lặp) chỉ giữ 1: 3 lần 'a b c d' → 2 đoạn", (() => { const verse = "a\nb\nc\nd"; return chunkLyrics([verse, verse, verse].join("\n")).length === 2; })());
check("tiếng Việt có dấu giữ nguyên", chunkLyrics("Em ơi đừng khóc\nNgày mai trời lại sáng\nMưa rồi sẽ tạnh").join("").includes("Ngày mai trời lại sáng"));
check("lyric LRC đầy đủ → chữ thuần, không còn [mm:ss]", !/\[\d\d:\d\d/.test(chunkLyrics("[00:01.00]a\n[00:02.00]b\n[00:03.00]c\n[00:04.00]d\n[00:05.00]e\n[00:06.00]f").join("\n")));
check("đoạn quá dài bị cắt 600 ký tự", chunkLyrics(Array.from({ length: 5 }, () => "x".repeat(300)).map((s, i) => s + i).join("\n"))[0].length <= 600);
check("lyricText nối bằng \\n", lyricText("[00:01.00]a\n[00:02.00]b") === "a\nb");
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
