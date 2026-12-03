# UI + Player

**Mục tiêu:** giao diện giống Spotify Web desktop, phát nhạc mượt.

**Đã chốt**
- Bố cục: sidebar trái, main giữa, thanh player cố định dưới đáy.
- Player toàn cục dùng thẻ `<audio>` và state Zustand, không bị remount khi chuyển trang.
- Nhạc phát từ R2 qua domain Cloudflare.
- Web desktop trước; mobile làm sau nếu còn giờ.

**Chưa bàn:** hàng đợi phát (queue), shuffle/repeat, màu và font cụ thể, trang Search có lọc theo loại không.

## Nhớ bài đang nghe (2026-12-03)
- Thanh player ẩn khi hàng đợi rỗng.
- IndexedDB (localforage) store `playback`, key `now-playing:<userId>`: hàng đợi (≤200 bài quanh bài đang nghe), index, thời điểm (giây), volume, shuffle, repeat. Lưu khi store đổi (debounce 400ms), mỗi 5s khi đang phát, khi ẩn/đóng tab. Vào lại: nạp ở trạng thái tạm dừng + tua tới thời điểm đã lưu. Đổi tài khoản → bỏ hàng đợi của người trước.
