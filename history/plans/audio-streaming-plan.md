# Tối ưu tốc độ phát nhạc (stream + prefetch)

**Trạng thái:** ghi chú để thảo luận sau, chưa chốt gì. Liên quan [player-plan.md](player-plan.md), [admin-plan.md](admin-plan.md) (upload) và [polish-plan.md](polish-plan.md).

**Mục tiêu:** từ lúc user bấm play đến lúc có tiếng càng ngắn càng tốt (Spotify khoảng 200ms; mốc thực tế cho app này khoảng 300-600ms nếu chưa prefetch).

## Hiện trạng
- Player dùng `<audio>` với `a.src = track.src` (`src/components/player-bar.tsx:25`), nên browser tự stream bằng HTTP Range request. Không cần fetch hết file mới phát, và tua không phải tải lại từ đầu.
- R2 hỗ trợ Range (trả `206 Partial Content`).
- `mediaUrl()` (`src/infra/media.ts`) trả URL public ổn định, cache được.
- R2 hiện dùng `pub-*.r2.dev` (không có CDN cache, bị giới hạn tốc độ) và CORS chỉ cho `http://localhost:3000`.

## Độ trễ đến từ đâu
Không phải do thiếu stream. Nguyên nhân thường gặp: file nặng (wav/flac), metadata `moov` của m4a nằm cuối file, không có CDN edge, không prefetch bài kế tiếp, mỗi bài mở kết nối mới.

## Các việc có thể làm (xếp theo hiệu quả)
1. **Encode về AAC/MP3 128-192 kbps khi upload.** Bài 3 phút khoảng 3-5 MB. Với m4a thêm `-movflags +faststart` để metadata nằm ở đầu file.
2. **Đặt `Cache-Control: public, max-age=31536000, immutable` lúc upload.** File nhạc không đổi nên cache vĩnh viễn được.
3. **Custom Domain thay `r2.dev`** để có Cloudflare CDN edge, HTTP/2 và HTTP/3. Khi đó cũng thêm origin production vào CORS.
4. **Prefetch bài kế tiếp** bằng một `Audio` thứ hai với `preload="auto"`, gán `src` khi bài hiện tại còn khoảng 10-15 giây. Cần có queue (player-plan đang ghi queue là "chưa bàn").
5. **Prefetch khi hover nút play:** `fetch(url, { headers: { Range: "bytes=0-262143" } })` để làm ấm cache.
6. **`preload="auto"`** trên `<audio>` nếu chưa đặt.

## Chưa chọn
- **HLS/DASH:** chia segment 2-10 giây, hợp khi cần bitrate thích ứng hoặc DRM. Đánh giá hiện tại: chưa cần, MP3/AAC + Range + CDN + prefetch là đủ.
- **`presignRead` (URL ký, hết hạn 1 giờ):** URL đổi mỗi lần nên browser và CDN không dùng lại cache. Với nhạc công khai thì giữ public URL. Nhạc private (ví dụ bài Suno để private) có thể cần cân nhắc riêng.

## Điểm cần quyết định khi bàn
- Việc 1 và 2 nên làm **cùng lúc với phần upload**, vì làm sau thì phải upload lại toàn bộ file đã có.
- Encode ở đâu: phía client trước khi upload, hay server/worker sau khi upload.
- Có cần nhiều mức bitrate (ví dụ 96/160 kbps) hay một mức là đủ.
- Bao giờ làm Custom Domain (phụ thuộc việc có domain trên Cloudflare DNS, và gắn với việc deploy).
