# Plan — Nhạc AI cho user (kie.ai Music API)

**Yêu cầu (Alex, 2026-12-11):** user **Premium** tự tạo bài hát bằng AI, **không giới hạn lượt**; dùng kie.ai Music API (`https://kie.ai/music-api`); Alex cấp API key sau → làm UI + logic trước, chưa có key thì app báo "chưa cấu hình" (giống Stripe).

## API kie.ai (đã đọc docs 2026-12-11)
- Tạo: `POST https://api.kie.ai/api/v1/jobs/createTask`, `Authorization: Bearer <KIE_API_KEY>`, body `{ model: "ai-music-api/generate", callBackUrl, input: { custom_mode, instrumental, model: "V6", prompt | (title, style, lyrics, vocal_gender) } }` → `{ code: 200, data: { taskId } }`. Giá ≈ 12 credit ($0.06) / lần, mỗi lần ra **2 biến thể**.
- Chờ kết quả: callback `POST` về `callBackUrl` (3 giai đoạn `text` / `first` / `complete`) **hoặc** poll `GET /api/v1/jobs/recordInfo?taskId=` (`state`: waiting / queuing / generating / success / fail).
- **File kết quả chỉ giữ 14 ngày** → khi xong phải tải về R2 của mình.
- Chữ ký webhook (HMAC `taskId.timestamp`) **không bao phủ body** → docs khuyên lấy kết quả thật bằng `recordInfo`. Thiết kế của mình: callback chỉ là **tín hiệu**, luôn hỏi lại kie.ai bằng API key rồi mới tin.
- Lỗi: 401 key sai · 402 hết credit · 429 quá tốc độ (20 request / 10 s).

## Quyết định
| # | Quyết định | Lý do |
|---|---|---|
| 1 | Chỉ **Premium** tạo được (Free thấy nút khoá → dialog nâng cấp); server kiểm lại bằng `requirePremium` | Alex: "user premium không giới hạn lượt gen" |
| 2 | **Không có hạn mức lượt**, nhưng có **trần đồng thời 2 job đang chạy / user** | Mỗi lượt tốn tiền thật của Alex (~$0.06): chặn vòng lặp / script bấm liên tục. Không phải quota |
| 3 | Dùng lại `suno_jobs` + `tracks.source='suno'` (nghĩa: bài AI của user; giữ tên để khỏi đụng ràng buộc DB, player / RLS / hiển thị đã sẵn) | Bài private theo chủ, không nghệ sĩ, hiển thị tên chủ — đã có `resolveTracks`, RLS `tracks read` |
| 4 | Bài **private** (`is_public=false`), không có nút công khai | Phạm vi nhỏ; chia sẻ để sau |
| 5 | Xong → tải mp3 + ảnh bìa về **R2 public bucket** `tracks/<id>/…` (key khó đoán, như ảnh bìa hiện tại) | kie.ai xoá sau 14 ngày; không dùng bucket Premium vì bài AI do chính user tạo |
| 6 | Hoàn tất **idempotent**: RPC `claim_ai_job` (service role) chỉ cho một nơi (callback hoặc poll) xử lý; kẹt > 3 phút thì được nhận lại | Callback và poll có thể cùng tới |
| 7 | Client poll `refreshMusicJob` mỗi 5 s (server hỏi kie.ai); callback là đường dự phòng khi user đóng tab | Vercel Hobby, không có worker nền |
| 8 | `/api/ai-music/callback` công khai (như webhook Stripe); nếu có `KIE_WEBHOOK_HMAC_KEY` thì kiểm chữ ký; **không tin body**, luôn gọi `recordInfo` | Docs kie.ai |

## Việc làm
- `0018_ai_music.sql` (Alex chạy trong SQL Editor): thêm cột `suno_jobs.params / error / updated_at`, trạng thái `processing`, `tracks.ai_job_id`, RPC `claim_ai_job`, bỏ policy cho user tự insert job.
- `src/use-cases/ai-music/*` (thuần, test bằng Node): kiểm đầu vào + dựng body kie.ai; chuẩn hoá phản hồi `recordInfo` / callback (chịu nhiều dạng); chữ ký webhook; luồng `start` / `refresh` / `finalize` với phụ thuộc truyền vào (kie, R2, DB).
- `src/infra/kie.ts`, `putObject` trong `src/infra/r2.ts`.
- Server actions `generateMusic` / `refreshMusicJob` / `dismissMusicJob` / `deleteAiSong`; route callback.
- UI: trang `/ai-music` (form Simple / Custom, danh sách đang tạo, danh sách bài của mình), mục "AI song" trong menu Create.
- Test: input, kie-task, flow (DB + kie + R2 giả). Test DB thật chỉ chạy sau khi Alex chạy `0018` (dọn rác theo CLAUDE.md).

## Việc của Alex
1. Lấy API key tại kie.ai/api-key → đặt `KIE_API_KEY` (Vercel + `.env.local`). Tuỳ chọn `KIE_WEBHOOK_HMAC_KEY` (kie.ai → Settings).
2. Chạy `0018_ai_music.sql`.
3. Nạp credit kie.ai; nên đặt trần chi tiêu theo giờ / ngày cho key ngay trong kie.ai (docs nói key có thể đặt giới hạn).

## Chưa kiểm chứng được khi chưa có key
- Dạng chính xác của `recordInfo` cho task nhạc (docs mô tả cả `state` chung lẫn `response.data[]`): code đọc cả hai dạng; lần gọi thật đầu tiên cần xác nhận.
- Chế độ Simple (`custom_mode:false`, chỉ `prompt`) theo ví dụ trong docs là chạy được, dù phần mô tả tham số có câu mâu thuẫn.
