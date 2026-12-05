-- Hone: Blend (Premium) — lời mời trộn gu hai người, kết quả là một playlist chung.
-- Chạy sau 0012. Chạy lại nhiều lần được (if not exists / drop policy if exists). Chỉ THÊM bảng mới, không đụng bảng cũ.
-- Ghi dữ liệu CHỈ qua server (service role, sau khi server đã xác thực + kiểm Premium của người gọi): bảng không có policy insert/update/delete.
-- Thiết kế: lời mời dành cho ĐÚNG MỘT người (target_id) — chỉ người đó nhận được, không phải ai có link cũng nhận.

create table if not exists blends (
  id uuid primary key default gen_random_uuid(),
  code uuid not null unique default gen_random_uuid(),          -- mã trong link /blend/<code>
  inviter_id uuid not null references profiles on delete cascade,
  target_id uuid not null references profiles on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'expired')),
  expires_at timestamptz not null default now() + interval '7 days',
  playlist_id uuid references playlists on delete cascade,      -- playlist bị xoá hẳn → blend biến mất, hai người blend lại được
  match_percent int check (match_percent between 0 and 100),    -- null = chưa đủ dữ liệu để tính
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  check (inviter_id <> target_id),                              -- không tự blend với chính mình
  check ((status = 'accepted') = (accepted_at is not null))
);

-- mỗi người mời chỉ giữ MỘT lời mời đang chờ cho cùng một người nhận (bấm lại → dùng lại link cũ)
create unique index if not exists blends_one_pending on blends (inviter_id, target_id) where status = 'pending';
-- một cặp (không phân biệt ai mời ai) chỉ có MỘT blend đã nhận
create unique index if not exists blends_one_accepted on blends (least(inviter_id, target_id), greatest(inviter_id, target_id)) where status = 'accepted';
create unique index if not exists blends_playlist on blends (playlist_id) where playlist_id is not null;
create index if not exists blends_target on blends (target_id);

alter table blends enable row level security;
-- chỉ hai người trong blend đọc được hàng của mình (mã mời không lộ cho ai khác)
drop policy if exists "blends read" on blends;
create policy "blends read" on blends for select to authenticated using (inviter_id = auth.uid() or target_id = auth.uid());

revoke all on blends from anon;
revoke insert, update, delete, truncate on blends from authenticated;
