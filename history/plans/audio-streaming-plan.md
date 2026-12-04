# Tối ưu tốc độ phát nhạc (stream + prefetch)

**Trạng thái:** đã tìm hiểu + đo thực tế 2026-12-04 (xem cuối file), **đề xuất chờ Alex chốt**. Liên quan [player-plan.md](player-plan.md), [admin-plan.md](admin-plan.md) (upload) và [polish-plan.md](polish-plan.md).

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

---

## Kết quả tìm hiểu (2026-12-04)

### Đã đo trên R2 thật (từ máy dev, ảnh 178 KB đã upload)
- `Accept-Ranges: bytes`; request có `Range: bytes=0-1023` → `206 Partial Content` + `Content-Range` đúng. **Stream bằng Range chạy được**, không cần HLS.
- TTFB 300-330 ms mỗi request, **không có `cf-cache-status`, không `Cache-Control`** (file upload hiện tại không đặt header này). Tức `r2.dev` đang đi thẳng tới origin, không qua cache CDN.
- Seed hiện tại là mp3 SoundHelix 8.9 MB/bài (Range cũng chạy). Chỉ là dữ liệu demo, nhạc thật sẽ nhẹ hơn.

### `Cache-Control` khi upload (đã thử với R2 thật)
- `PutObjectCommand({ CacheControl })` mặc định **không được ký** (`SignedHeaders = content-length;host`): client gửi header thì R2 lưu, **quên gửi cũng vẫn nhận (200)** → không ép được.
- Thêm `{ signableHeaders: new Set(["cache-control", "content-type"]) }` vào `getSignedUrl` → header được ký; PUT thiếu hoặc sai `Cache-Control` / `Content-Type` đều **403**, đúng cả hai → 200, và GET trả `cache-control: public, max-age=31536000, immutable`. Làm cách này ở F3 (sửa `presignUpload` trong `infra/r2.ts`). Đồng thời chặn luôn việc đổi `Content-Type` sang loại khác.
- Ảnh bìa playlist (đã upload trước đó) cũng nên đặt header này (immutable vì key có uuid) — sửa chung trong `presignUpload`.

- **CORS bắt buộc đi kèm:** vì `cache-control` được ký, trình duyệt phải gửi header này → preflight xin `Access-Control-Request-Headers: content-type,cache-control`. Bucket R2 phải có `AllowedHeaders` gồm `content-type` và `cache-control` (hoặc `*`), nếu không PUT bị chặn (403 ở preflight). Lỗi này không lộ ở test Node (không đi qua CORS) → `scripts/test-r2.mjs` giờ preflight đúng hai header.

### Custom Domain (việc 3)
- Cloudflare ghi rõ `r2.dev` **bị giới hạn tốc độ (429), không dành cho production, không hỗ trợ cache / WAF**; muốn cache phải dùng Custom Domain ([docs](https://developers.cloudflare.com/r2/buckets/public-buckets/)). Khi đã có custom domain nên tắt public `r2.dev`.
- `honetrade.com` đang ở Cloudflare DNS (Alex làm DMARC ở đó) nên gắn được, ví dụ `media.honetrade.com`. Đây là việc ảnh hưởng tốc độ lớn nhất sau khi có nhạc thật; làm trước khi deploy, không cần chờ F.
- Khi đổi: đặt `R2_PUBLIC_URL=https://media.honetrade.com`, thêm origin vào CORS bucket. Hàng DB lưu `audio_key` (không lưu URL đầy đủ) nên đổi domain không phải sửa dữ liệu.

### Encode khi upload (việc 1): **đề xuất không encode, chỉ kiểm tra**
- Người upload nhạc duy nhất là admin (tin cậy, ít bài), và nhạc Suno (G) trả về sẵn mp3. Không có lý do để dựng pipeline transcode.
- Encode phía trình duyệt kém tin cậy: AAC qua WebCodecs **không chạy trên Firefox và Linux desktop**; MDN khuyên Opus thay AAC ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Codec_selection)); phía server thì Cloudflare Workers không chạy ffmpeg. (lamejs / ffmpeg.wasm chưa kiểm chứng.)
- Thay vào đó, validate ở F3: **chỉ nhận mp3 và m4a, tối đa 15 MB** (≈ 10 phút ở 192 kbps). Bỏ wav/ogg khỏi danh sách đã đề xuất ở admin-plan (wav 3 phút đã ≈ 30 MB, phá mục tiêu độ trễ). Với mp3: đọc 10 byte đầu, nếu thẻ **ID3v2** (hay chứa ảnh bìa nhúng, làm bài bắt đầu chậm) > 512 KB thì **từ chối** kèm hướng dẫn gỡ ảnh (`use-cases/mp3.ts`). Với m4a: đọc vài chục byte đầu file trong trình duyệt, **từ chối nếu atom `moov` nằm sau `mdat`** (không faststart) kèm thông báo "re-export with fast start".

### Prefetch (việc 4-6): làm ở phần H, không phụ thuộc DB
- Ghi chú cũ "queue chưa bàn" đã **lỗi thời**: player có queue + `index` (`stores/player-store`), nên biết bài kế tiếp (kể cả khi shuffle/repeat).
- `<audio>` trong `player-bar.tsx` chưa đặt `preload` → trình duyệt tự chọn (Chrome mặc định `metadata`). Việc rẻ nhất: `preload="auto"`.
- Prefetch bài kế: `Audio` thứ hai, gán `src` khi bài hiện tại còn ≤ 15 s (hoặc đã nghe 50%). Chỉ có tác dụng khi file có `Cache-Control` và dùng Custom Domain; trên `r2.dev` thì cache không đáng tin.
- Prefetch khi hover nút play (Range 256 KB): nhỏ, làm sau cùng.

### Nhạc private (Suno, G)
- Giữ `presignRead` (URL ký 1 giờ) chỉ cho bài **private**; bài public dùng URL public ổn định để cache được. Hệ quả: bài private không cache giữa các lần mở, chấp nhận được. Quyết định cụ thể ở phần G.

### Đề xuất thứ tự
1. **F3:** `presignUpload` ký `cache-control` + `content-type`; validate mp3/m4a ≤ 15 MB (+ kiểm tra moov-first); key `tracks/<trackId>/<uuid>.<ext>` (uuid mới mỗi lần upload: file cache vĩnh viễn nên không được ghi đè cùng key).
2. **Trước deploy:** Custom Domain `media.honetrade.com` + CORS.
3. **H:** `preload="auto"`, prefetch bài kế, hover-prefetch.
- Chưa cần: HLS/DASH, nhiều mức bitrate (một mức là đủ cho nhạc admin chọn sẵn).

