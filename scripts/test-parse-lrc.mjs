// Chạy: node scripts/test-parse-lrc.mjs (Node >= 22.18)
import { activeLine, parseLyrics } from "../src/use-cases/parse-lrc.ts";
import { useClock } from "../src/stores/clock-store.ts";

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const J = JSON.stringify;

let p = parseLyrics("[ti:Song]\n[ar:Me]\n[00:12.50]Hello\n[01:05]World\r\n[00:03.5]Intro");
check("synced: bỏ [ti]/[ar], sắp theo thời gian, đọc [m:ss] và phần thập phân", p.synced && J(p.lines) === J([{ time: 3.5, text: "Intro" }, { time: 12.5, text: "Hello" }, { time: 65, text: "World" }]), J(p));

p = parseLyrics("[00:10.00][00:30.00]Chorus\n[00:20.00]Verse");
check("nhiều mốc trên một dòng → lặp dòng, sắp theo thời gian", p.synced && J(p.lines.map((l) => [l.time, l.text])) === J([[10, "Chorus"], [20, "Verse"], [30, "Chorus"]]), J(p));

p = parseLyrics("[00:01.00]A\n[00:05.00]\n[00:08.00]B");
check("dòng chỉ có mốc (không lời) được giữ để tắt dòng sáng", p.synced && p.lines.length === 3 && p.lines[1].text === "" && p.lines[1].time === 5);

p = parseLyrics("[offset:+500]\n[00:10.00]A\n[offset:ignored]\n[00:00.20]B");
check("[offset:+500] → lời hiện sớm 0,5 s, không âm", p.synced && p.lines[0].time === 0 && p.lines[1].time === 9.5, J(p));
p = parseLyrics("[offset:-1000]\n[00:10.00]A");
check("[offset:-1000] → lời hiện muộn 1 s", p.synced && p.lines[0].time === 11);

p = parseLyrics("[00:01.00]<00:01.00>Hel<00:01.40>lo <00:02.00>you");
check("enhanced LRC: bỏ thẻ theo từ, giữ lời", p.synced && p.lines[0].text === "Hello you", J(p));
p = parseLyrics("[00:01.5]a\n[00:02.50]b\n[00:03.123]c\n[00:04:50]d");
check("phần thập phân 1–3 chữ số và dấu ':' đều đọc được", p.synced && J(p.lines.map((l) => l.time)) === J([1.5, 2.5, 3.123, 4.5]), J(p));
p = parseLyrics("[00:01.00]  spaced   \n  [00:02.00]indent");
check("cắt khoảng trắng đầu / cuối; dòng thụt vào vẫn nhận", p.synced && p.lines[0].text === "spaced" && p.lines[1].text === "indent");

p = parseLyrics("[ti:X]\nLine one\n\n\n\nLine two\n  \nLine three\n\n");
check("chữ thường: bỏ [ti], gộp dòng trống liên tiếp, cắt đầu/cuối", !p.synced && J(p.lines) === J(["Line one", "", "Line two", "", "Line three"]), J(p));
p = parseLyrics("[verse 1]\nla la\nsee [00:12.50] inline");
check("[verse 1] và mốc giữa dòng không làm thành synced", !p.synced && p.lines.length === 3 && p.lines[0] === "[verse 1]", J(p));
check("chuỗi rỗng → chữ thường, không dòng", J(parseLyrics("")) === J({ synced: false, lines: [] }));

const L = [{ time: 5, text: "a" }, { time: 10, text: "b" }, { time: 10, text: "c" }, { time: 20, text: "d" }];
check("activeLine: trước dòng đầu = -1", activeLine(L, 0) === -1 && activeLine(L, 4.99) === -1);
check("activeLine: đúng mốc / giữa hai mốc", activeLine(L, 5) === 0 && activeLine(L, 9.9) === 0 && activeLine(L, 15) === 2 && activeLine(L, 20) === 3 && activeLine(L, 999) === 3);
check("activeLine: hai dòng cùng mốc → dòng sau; danh sách rỗng = -1", activeLine(L, 10) === 2 && activeLine([], 5) === -1);

const c = useClock.getState();
c.setTime(12.5);
check("clock store: lưu thời điểm", useClock.getState().time === 12.5);
let got = -1;
c.setSeek((t) => { got = t; });
useClock.getState().seek?.(42);
check("clock store: gọi hàm tua đã đăng ký", got === 42);
c.setSeek(null);
check("clock store: gỡ hàm tua", useClock.getState().seek === null);
c.setDuration(215.4);
check("clock store: lưu độ dài bài (cho thanh tua ở màn hình toàn màn hình)", useClock.getState().duration === 215.4);
c.setDuration(NaN); check("clock store: duration NaN (bài chưa nạp xong) → 0, không làm hỏng thanh tua", useClock.getState().duration === 0);
c.setDuration(Infinity); check("clock store: duration Infinity (luồng chưa biết độ dài) → 0", useClock.getState().duration === 0);

console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
