# Hoàn thiện (phần H) — bắt đầu 2026-12-04

**Mục tiêu:** giống Spotify nhất có thể, chạy nhanh, luồng chính không lỗi, lên production.
Phần G (Suno AI) để sau theo ý Alex.

## H1. Tốc độ phát nhạc  (xem [audio-streaming-plan.md](audio-streaming-plan.md))
- [x] `preload="auto"` cho thẻ `<audio>` của player.
- [ ] **Custom Domain cho R2** (`media.honetrade.com`): việc ảnh hưởng nhiều nhất (r2.dev ~300 ms, không cache, bị giới hạn tốc độ). Cần Alex gắn trong Cloudflare, rồi đổi `R2_PUBLIC_URL`, thêm origin vào CORS, tắt public r2.dev.
- [ ] **Prefetch bài kế tiếp** — CHƯA làm, lý do:
  - R2 trả `Vary: Origin` → request CORS (fetch) và request của `<audio>` (không Origin) có khoá cache khác nhau → cách "fetch để làm ấm cache" vô dụng (đã đo header).
  - Cách chắc chắn là **hai thẻ `<audio>` luân phiên** (thẻ nạp sẵn trở thành thẻ chính khi hết bài). Đụng vào lõi player (persistence, volume, mediaSession, seek) và **không đo / kiểm tra được khi Chrome chưa kết nối** → rủi ro hỏng thứ Alex đã test kỹ. Làm khi có trình duyệt để đo, và sau khi có Custom Domain (có CDN thì lợi ích còn lại nhỏ hơn).
  - Shuffle: bài kế được chọn ngẫu nhiên lúc bấm next → không prefetch được nếu không đổi store.
  - Hover-prefetch nút play: bỏ (cùng lý do cache + lợi ích nhỏ).

## H2. Test các luồng chính
- [x] `pnpm test` / `pnpm test:unit` (`scripts/test-all.mjs`): 28 file, 443 check (logic thuần + RLS / R2 / save-track thật + guard / pages / cover / admin ×4 / identity trên app). Đã chạy full: ALL PASS.
- [ ] Thử tay bằng trình duyệt (Alex) trước khi deploy: danh sách ở cuối file.

## H3. Deploy production — **Vercel** (Alex chốt 2026-12-04, thay cho Cloudflare)
Lý do: Next 16 cacheComponents / PPR chạy native; Cloudflare cần OpenNext (chưa rõ hỗ trợ 16.5) và gói free giới hạn bundle 3 MB (aws-sdk). Nhạc đi thẳng browser ↔ R2 nên không phụ thuộc host.
- [x] Project `hone-music` (nối GitHub `HaiUTC/hone-music`: push `main` tự deploy), 9 biến môi trường (Production), `pnpm`/Node 22 tự nhận.
- [x] `vercel deploy --prod` → https://hone-music.vercel.app (edge hkg1, build 33 s). Chạy test trên bản deploy: guard / pages / cover-flow / hone-identity **ALL PASS**. `admin-users` / `admin-playlists` không chạy được trên Vercel vì test đọc ID Server Action từ `.next` local (ID khác theo từng build) — không phải lỗi app; vẫn pass ở local.
- [x] Domain `music.honetrade.com` đã thêm vào project.
- [ ] **Alex:** Cloudflare DNS: `A music 76.76.21.21`, **Proxy = DNS only (đám mây xám)**; chờ Vercel báo Valid.
- [ ] **Alex:** Supabase → Authentication → URL Configuration: Site URL `https://music.honetrade.com`; Redirect URLs thêm `https://music.honetrade.com/**`.
- [ ] **Alex:** R2 CORS thêm origin `https://music.honetrade.com` (AllowedMethods PUT/GET/HEAD, AllowedHeaders `content-type, cache-control`).
- [x] Region hàm: Supabase ở Tokyo → `vercel.json` `regions: ["hnd1"]` (trước: Home ~1,2 s TTFB từ VN, hàm ở iad1).
- [x] `music.honetrade.com` hoạt động (qua Cloudflare proxy cam → Vercel); `guard`, `pages`, `hone-identity` ALL PASS trên domain thật. Vercel khuyên DNS only (xám); proxy vẫn chạy được miễn SSL mode Full.
- Google OAuth không cần đổi (redirect URI là của Supabase).

## H4. Đánh bóng UI (cần Alex chỉ ra chỗ chưa giống Spotify; mình chưa xem được giao diện thật)
Đã làm: panel lyric (micro), Queue panel (2 tab: Queue / Recently played), skeleton khi tải (`components/skeleton.tsx`, làm fallback của mọi `<Suspense>`), 404 + trang lỗi đúng khung app, tiêu đề tab tĩnh (`%s • Hone`). Panel Now playing đã xong. Còn thiếu: chip Profiles ở search (đợi phần Suno), tiêu đề tab động theo tên playlist / nghệ sĩ, favicon riêng, trạng thái trống từng trang.

## H5. Nợ kỹ thuật (xem cuối TASKS.md)
- [x] Đăng ký giữ `next`; Recently played / Recent searches tách theo tài khoản.
- [ ] File R2 mồ côi; thu hồi link mời + gỡ thành viên; `~/package.json` làm Next cảnh báo lockfile.

## Danh sách thử tay trước deploy
Đăng ký + xác nhận email → đăng nhập → tạo playlist → thêm bài → mời bằng link bằng tài khoản 2 → tim / popover → nghe nhạc (next / prev / shuffle / repeat / tua / đóng mở lại trình duyệt vẫn nhớ bài) → admin: user / nghệ sĩ / bài (upload mp3 thật + lyric) / featured → xem Home thấy playlist featured với logo Hone.
