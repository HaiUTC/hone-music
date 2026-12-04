# Lyric chạy theo nhạc — chốt 2026-12-04

**Mục tiêu:** panel lyric kiểu Spotify (dòng đang hát sáng + tự cuộn, bấm dòng để tua). Bản **demo**, nên được dùng nguồn bên thứ ba (LRCLIB).

## Nguồn lyric & thứ tự ưu tiên
**Synced Lyric > Plain Lyric > Tự upload** (nhạc admin). Nhạc Suno: chữ tĩnh lấy từ Suno (không có mốc thời gian).

## Lấy lyric ở đâu: trong form upload / sửa bài (admin), không lazy-fetch khi user nghe
1. Admin nhập tên bài → bấm **Find lyrics** (hoặc tự tìm khi rời ô tên) → server gọi `GET https://lrclib.net/api/search?track_name=<tên>` (kèm `artist_name` nếu đã chọn nghệ sĩ để thu hẹp). Gửi `User-Agent` chung của app, không kèm thông tin cá nhân.
2. Hiện danh sách kết quả (tên · nghệ sĩ · thời lượng · nhãn **Synced** / **Plain**) để admin **chọn đúng bài**. Đã đo: tìm "Yellow" ra 20 kết quả toàn bài khác nhau (11 có synced, 9 chỉ plain) → không thể tự lấy kết quả đầu tiên.
3. Sắp xếp gợi ý: có Synced trước, rồi Plain; trong cùng nhóm ưu tiên đúng tên nghệ sĩ và thời lượng gần file vừa upload (±3 s).
4. Chọn → điền vào ô lyric (admin xem / sửa được) → lưu cùng bài. Không có kết quả (API trả `[]`) hoặc không ưng → **tự dán / upload `.lrc` / `.txt`** (ưu tiên thấp nhất, chỉ dùng khi hai nguồn trên không có).
- Dữ liệu lưu thẳng vào DB lúc admin bấm Save → user nghe không phụ thuộc LRCLIB, không có độ trễ.
- Quy tắc chọn: kết quả Synced luôn xếp trước Plain; chỉ khi không có Synced mới dùng Plain; không có cả hai mới nhập tay. Admin vẫn có thể tự chọn khác trong danh sách.

## Dữ liệu
- `tracks.lyrics text null` — LRC (`[mm:ss.xx]` + lời) hoặc văn bản thường.
- `tracks.lyrics_source text null check in ('lrclib','manual','suno')` — để ghi "Lyrics: LRCLIB" ở cuối panel.
- Đọc cùng bài (RLS của `tracks`), không cần bảng riêng. Một migration nhỏ (`0004`) khi làm F3.

## Định dạng (xem trao đổi 2026-12-04)
- Có mốc `[mm:ss.xx]` ở đầu dòng → đồng bộ; không có → chữ tĩnh. Hỗ trợ `[offset:±ms]`, dòng chỉ có mốc (không lời) để tắt dòng sáng, nhiều mốc trên một dòng, tự sắp theo thời gian. Bỏ qua `[ti:]`, `[ar:]`. Không làm enhanced LRC (theo từng từ).
- Module thuần `use-cases/parse-lrc.ts` (+ `scripts/test-parse-lrc.mjs`): đọc LRC → `{ time, text }[]`, và `activeLine(lines, t)`.
- Giới hạn: UTF-8, ≤ 50 KB.

## Hiển thị — đã làm 2026-12-04
- Nút micro (`MicrophoneStage`) ở góc phải thanh player → `components/lyrics-panel.tsx` (cột phải 22rem, giống panel Add; mở panel này thì đóng panel kia).
- Tải lyric **khi mở panel** bằng client trình duyệt (`tracks.lyrics, lyrics_source`, RLS của `tracks`), không nhét lyric vào danh sách bài (tránh phình RSC payload, tối đa 50 KB/bài).
- `use-cases/parse-lrc.ts`: `parseLyrics` (synced / chữ thường; nhiều mốc / dòng, `[offset:]`, bỏ thẻ `[ti:]`, bỏ thẻ enhanced `<mm:ss.xx>` nhưng giữ lời), `activeLine` (tìm nhị phân). Dòng chỉ có mốc hiện "♪".
- `stores/clock-store.ts` (thời điểm đang phát + hàm tua do player đăng ký) và `stores/lyrics-panel-store.ts`. Player vẫn giữ thẻ `<audio>`; panel chỉ đọc store.
- Dòng sáng = trắng, dòng đã qua mờ 40%, dòng sắp tới mờ 60%; tự cuộn dòng đang hát ra giữa; người dùng tự cuộn (wheel / chạm) thì tạm dừng tự cuộn 3 s; bấm dòng → tua tới mốc.
- Cuối panel: "Lyrics from LRCLIB" / "Lyrics from Suno" (nguồn manual không ghi).
- Chưa làm: chế độ lyric toàn màn hình (kiểu Spotify nền màu), karaoke theo từng từ.

## Suno (phần G)
- Kết quả Suno chỉ có chữ lời, không có mốc → lưu thành chữ tĩnh, `lyrics_source = 'suno'`.
- Mốc thời gian chỉ có ở endpoint "timestamped lyrics" của vài nhà cung cấp API bên thứ ba (định dạng riêng, tính thêm credit). Nếu nhà cung cấp chọn ở G có, đổi sang LRC rồi lưu vào cùng cột; panel đã đọc được cả hai dạng nên không phải sửa phía hiển thị.

## Rủi ro
Lyric LRCLIB do cộng đồng đóng góp, bản quyền không rõ ràng, điều khoản thương mại chưa xác nhận từ nguồn chính thức. Chấp nhận cho demo; làm thật phải đổi sang nguồn có giấy phép.
