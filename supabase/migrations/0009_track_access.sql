-- Hone: nhạc bản quyền chỉ Premium — cột tracks.access ('free' | 'premium').
-- Chạy sau 0008_billing. Chạy lại nhiều lần được. KHÔNG tự đổi bài hiện có (mặc định 'free'): admin chọn bài Premium bằng setTrackAccess.
--
-- Không sửa guard_track_update (0001): trigger so sánh to_jsonb(new) - 'is_public' với bản cũ nên cột `access` mới
-- tự được bảo vệ — user thường không đổi được access, chỉ admin / service role.
-- RLS "tracks read" giữ nguyên: ai đăng nhập cũng thấy metadata bài Premium (để hiện khoá trong danh sách); chỉ file audio bị chặn (Worker + /api/stream).

alter table tracks add column if not exists access text not null default 'free';

-- ràng buộc đặt tên để chạy lại được (drop rồi add)
alter table tracks drop constraint if exists tracks_access_check;
alter table tracks add constraint tracks_access_check check (access in ('free', 'premium'));

-- Premium chỉ dành cho nhạc admin tải lên (manual): bài Suno của user luôn free.
alter table tracks drop constraint if exists tracks_premium_manual_check;
alter table tracks add constraint tracks_premium_manual_check check (access = 'free' or source = 'manual');

comment on column tracks.access is 'free: audio ở bucket R2 public (tracks/<id>/…). premium: audio ở bucket private (premium/tracks/<id>/…), chỉ phát qua /api/stream/<id> + Cloudflare Worker.';
