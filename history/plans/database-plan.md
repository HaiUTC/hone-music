# Database (đã chốt 2026-12-03)

**Mục tiêu:** schema Postgres trên Supabase, phân quyền bằng RLS thay cho code. File: `supabase/migrations/0001_init.sql`, `supabase/seed.sql`.

## Bảng
- `profiles` (id = auth.users.id, email, display_name, avatar_key, role user/admin) — trigger tự tạo khi đăng ký; người khác xem qua view `public_profiles` (không lộ email).
- `artists` (name, bio, image_key) — admin quản lý; **không xoá được nếu còn nhạc** (`on delete restrict`).
- `tracks` (title, artist_id, owner_id, audio_key, cover_key, duration, source manual/suno, is_public) — **dùng chung cho nhạc admin và Suno**.
  - manual: có artist_id, luôn công khai. suno: artist_id null, owner_id = người tạo, mặc định private, user bật/tắt `is_public`.
- `playlists` (owner_id, name, is_public, is_featured) — public: ai có link xem được; featured: admin bật để hiện ở Home.
- `playlist_tracks` (playlist_id, track_id, added_at) — sắp theo `added_at`, không có position.
- `likes` (user_id, track_id) — Liked Songs.
- `suno_jobs` (user_id, prompt, status, provider_task_id, track_id) — theo dõi tiến trình tạo nhạc.

## Quy ước
- `audio_key` / `cover_key` / `image_key` / `avatar_key` là **đường dẫn file trong bucket R2**, không phải URL; URL = `R2_PUBLIC_URL/key` (`infra/r2.ts: publicUrl`).
- Profile user có route `/user/[id]` dùng chung component với `/artist/[id]`: hiển thị tên + ảnh và các bài `is_public` của user đó. Tên lấy từ `display_name`.
- Bài/playlist đang nằm trong playlist người khác mà chuyển private → người khác không phát được (RLS chặn), UI hiện "không khả dụng".

## RLS tóm tắt
- Hàm `is_admin()` (security definer) dùng chung các policy.
- tracks: đọc nếu manual / public / của mình / admin; chỉ admin insert; Suno insert bằng service role (webhook); chủ bài chỉ đổi được `is_public` (trigger `guard_track_update`).
- playlists: đọc nếu của mình / public / featured; chỉ admin bật `is_featured`.
- Không cho user tự đổi `role` (trigger `guard_role`).

## Chưa làm / để sau
- "Lưu playlist người khác vào thư viện" (không làm ở bản đầu).
- Tìm kiếm: bắt đầu bằng `ilike`; `pg_trgm` nếu chậm.
