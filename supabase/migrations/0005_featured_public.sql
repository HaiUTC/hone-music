-- Hone: chỉ playlist public mới được featured (featured thì mọi người xem được, kể cả khi đang private).
-- Chạy sau 0004. Chạy lại nhiều lần được.

-- dọn dữ liệu cũ: gỡ featured khỏi playlist đang private
update playlists set is_featured = false where is_featured and not is_public;

alter table playlists drop constraint if exists playlists_featured_public;
alter table playlists add constraint playlists_featured_public check (not is_featured or is_public);

-- Chuyển playlist về private → tự gỡ featured (chạy cho mọi người gọi, kể cả admin). Phần còn lại giữ nguyên như 0003.
create or replace function guard_playlist_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_public then new.is_featured := false; end if;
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
