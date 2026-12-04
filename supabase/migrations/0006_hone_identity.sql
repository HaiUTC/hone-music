-- Hone: admin hiển thị với người dùng là "Hone" (tên + logo), không lộ tên thật.
-- Che ngay ở view public_profiles (mọi nơi hiện tên chủ / thành viên / chủ bài Suno đều đọc từ đây) và hàm xem trước lời mời.
-- Chạy sau 0005. Chạy lại nhiều lần được. Trang admin vẫn đọc bảng profiles nên thấy tên thật.

-- thêm cột is_hone ở CUỐI (create or replace view chỉ cho thêm cột ở cuối); client dùng cờ này để vẽ logo thay avatar
create or replace view public_profiles as
  select id,
         case when role = 'admin' then 'Hone' else display_name end as display_name,
         case when role = 'admin' then null else avatar_key end as avatar_key,
         (role = 'admin') as is_hone
  from profiles;
grant select on public_profiles to authenticated;

create or replace function playlist_invite_preview(invite uuid) returns table (id uuid, name text, owner_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, case when pr.role = 'admin' then 'Hone' else pr.display_name end
  from public.playlist_invites i
  join public.playlists p on p.id = i.playlist_id
  join public.profiles pr on pr.id = p.owner_id
  where i.code = invite
$$;
