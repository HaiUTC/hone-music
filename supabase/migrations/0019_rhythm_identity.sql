-- Rhythm: đổi tên hiển thị của tài khoản admin từ "Hone" sang "Rhythm" (định nghĩa gốc ở 0006 / 0017).
-- Chạy sau 0017. Chạy lại được. Chỉ thay view + hàm, không đổi dữ liệu.

create or replace view public_profiles as
  select id,
         case when role = 'admin' then 'Rhythm' else display_name end as display_name,
         case when role = 'admin' then null else avatar_key end as avatar_key,
         (role = 'admin') as is_hone
  from profiles;
grant select on public_profiles to authenticated;

create or replace function playlist_invite_preview(invite uuid) returns table (id uuid, name text, owner_name text, cover_key text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, case when pr.role = 'admin' then 'Rhythm' else pr.display_name end, p.cover_key
  from public.playlist_invites i
  join public.playlists p on p.id = i.playlist_id
  join public.profiles pr on pr.id = p.owner_id
  where i.code = invite
$$;
revoke all on function playlist_invite_preview(uuid) from public, anon;
grant execute on function playlist_invite_preview(uuid) to authenticated;
