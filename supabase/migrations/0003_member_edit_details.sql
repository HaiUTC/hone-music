-- Hone: mọi thành viên playlist được sửa tên / mô tả / ảnh bìa / public-private.
-- Chỉ việc chuyển quyền "chủ" bị hạn chế (chủ rời playlist → chuyển cho thành viên khác).
-- Chạy sau 0002_playlist_collab.sql. Chạy lại nhiều lần được.

drop policy if exists "playlists update" on playlists;
create policy "playlists update" on playlists for update to authenticated
  using (owner_id = auth.uid() or is_member(id) or is_admin())
  with check ((owner_id = auth.uid() or is_member(id) or is_admin()) and (not is_featured or is_admin()));

create or replace function guard_playlist_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.owner_id <> old.owner_id and (
         old.owner_id <> auth.uid()
         or not exists (select 1 from public.playlist_members where playlist_id = new.id and user_id = new.owner_id)
       ) then
      raise exception 'ownership can only go to another member';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists playlists_guard_update on playlists;
create trigger playlists_guard_update before update on playlists for each row execute function guard_playlist_update();
