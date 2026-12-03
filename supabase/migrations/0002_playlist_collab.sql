-- Hone: playlist cộng tác (thành viên, link mời, mô tả, ảnh bìa)
-- Chạy sau 0001_init.sql.

-- ───────── Cột mới ─────────
alter table playlists add column description text;
alter table playlists add column cover_key text; -- key file trong R2
alter table playlist_tracks add column added_by uuid references profiles on delete set null default auth.uid();

-- ───────── Bảng ─────────
-- Thành viên playlist (chủ cũng là thành viên). Thành viên được thêm/bỏ bài; chỉ chủ sửa thông tin.
create table playlist_members (
  playlist_id uuid references playlists on delete cascade,
  user_id uuid references profiles on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (playlist_id, user_id)
);
create index on playlist_members (user_id);

-- Mã mời: tách bảng riêng để chỉ thành viên đọc được (playlist public vẫn không lộ mã)
create table playlist_invites (
  playlist_id uuid primary key references playlists on delete cascade,
  code uuid not null unique default gen_random_uuid()
);

-- ───────── Hàm / trigger ─────────
create function is_member(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.playlist_members where playlist_id = pid and user_id = auth.uid())
$$;

-- Tạo playlist → chủ tự thành thành viên + có mã mời
create function handle_new_playlist() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.playlist_members (playlist_id, user_id) values (new.id, new.owner_id);
  insert into public.playlist_invites (playlist_id) values (new.id);
  return new;
end $$;
create trigger on_playlist_created after insert on playlists for each row execute function handle_new_playlist();

-- Backfill cho playlist đã có
insert into playlist_members (playlist_id, user_id) select id, owner_id from playlists on conflict do nothing;
insert into playlist_invites (playlist_id) select id from playlists on conflict do nothing;

-- Xem trước lời mời (người chưa là thành viên không đọc được playlist private)
create function playlist_invite_preview(invite uuid) returns table (id uuid, name text, owner_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, pr.display_name
  from public.playlist_invites i
  join public.playlists p on p.id = i.playlist_id
  join public.profiles pr on pr.id = p.owner_id
  where i.code = invite
$$;

-- Tham gia bằng mã mời → trả về id playlist
create function join_playlist(invite uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select playlist_id into pid from public.playlist_invites where code = invite;
  if pid is null then raise exception 'invalid invite'; end if;
  insert into public.playlist_members (playlist_id, user_id) values (pid, auth.uid()) on conflict do nothing;
  return pid;
end $$;

-- "Xoá" playlist: còn thành viên khác → chỉ rời (chủ rời thì quyền chủ chuyển cho người vào sớm nhất); thành viên cuối → xoá vĩnh viễn
create function leave_playlist(pid uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not exists (select 1 from public.playlist_members where playlist_id = pid and user_id = auth.uid()) then
    raise exception 'not a member';
  end if;
  select count(*) into n from public.playlist_members where playlist_id = pid;
  if n <= 1 then
    delete from public.playlists where id = pid;
    return 'deleted';
  end if;
  delete from public.playlist_members where playlist_id = pid and user_id = auth.uid();
  update public.playlists
    set owner_id = (select user_id from public.playlist_members where playlist_id = pid order by joined_at limit 1)
    where id = pid and owner_id = auth.uid();
  return 'left';
end $$;

-- ───────── RLS ─────────
alter table playlist_members enable row level security;
alter table playlist_invites enable row level security;

-- ai thấy được playlist thì thấy danh sách thành viên; ghi chỉ qua join_playlist / leave_playlist
create policy "members read" on playlist_members for select to authenticated
  using (exists (select 1 from playlists p where p.id = playlist_id));
create policy "invites read" on playlist_invites for select to authenticated using (is_member(playlist_id));

drop policy "playlists read" on playlists;
create policy "playlists read" on playlists for select to authenticated
  using (owner_id = auth.uid() or is_member(id) or is_public or is_featured or is_admin());

-- xoá trực tiếp chỉ dành cho admin; user dùng leave_playlist()
drop policy "playlists delete" on playlists;
create policy "playlists delete" on playlists for delete to authenticated using (is_admin());

-- thành viên được thêm / bỏ bài
drop policy "pt write" on playlist_tracks;
create policy "pt write" on playlist_tracks for all to authenticated
  using (exists (select 1 from playlists p where p.id = playlist_id and (is_member(p.id) or is_admin())))
  with check (exists (select 1 from playlists p where p.id = playlist_id and (is_member(p.id) or is_admin())));
