-- Hone: Your Library nhiều loại mục — theo dõi nghệ sĩ, lưu playlist của người khác (chỉ nghe), 3 ảnh nghệ sĩ, giới hạn tên user.
-- Chạy sau 0006. Chạy lại nhiều lần được.

-- ───────── 3 ảnh nghệ sĩ: image_key = avatar (đã có), cover = banner đầu trang, about = ảnh nền khối About ─────────
alter table artists add column if not exists cover_key text;
alter table artists add column if not exists about_key text;

-- ───────── Theo dõi nghệ sĩ ─────────
create table if not exists artist_follows (
  user_id uuid not null references profiles on delete cascade,
  artist_id uuid not null references artists on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, artist_id)
);
create index if not exists artist_follows_user_idx on artist_follows (user_id, created_at desc);

alter table artist_follows enable row level security;
drop policy if exists "follows own" on artist_follows;
create policy "follows own" on artist_follows for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────── Lưu playlist của người khác (chỉ nghe — KHÔNG phải thành viên nên không sửa được gì) ─────────
create table if not exists saved_playlists (
  user_id uuid not null references profiles on delete cascade,
  playlist_id uuid not null references playlists on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (user_id, playlist_id)
);
create index if not exists saved_playlists_user_idx on saved_playlists (user_id, saved_at desc);
create index if not exists saved_playlists_playlist_idx on saved_playlists (playlist_id);

alter table saved_playlists enable row level security;
drop policy if exists "saves read own" on saved_playlists;
drop policy if exists "saves insert" on saved_playlists;
drop policy if exists "saves delete own" on saved_playlists;
-- chỉ đọc / xoá hàng của mình
create policy "saves read own" on saved_playlists for select to authenticated using (user_id = auth.uid());
create policy "saves delete own" on saved_playlists for delete to authenticated using (user_id = auth.uid());
-- chỉ lưu được playlist công khai (hoặc featured) mà mình chưa là thành viên
create policy "saves insert" on saved_playlists for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from playlists p where p.id = playlist_id and (p.is_public or p.is_featured) and not is_member(p.id))
  );

-- Số lượt lưu của một playlist. Bảng chỉ cho đọc hàng của mình nên đếm qua hàm này (chỉ trả con số, không lộ ai đã lưu);
-- playlist mà người gọi không đọc được (private của người khác) → 0.
create or replace function playlist_save_count(pid uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select case
    when exists (
      select 1 from public.playlists p
      where p.id = pid and (p.is_public or p.is_featured or public.is_member(p.id) or public.is_admin())
    ) then (select count(*) from public.saved_playlists where playlist_id = pid)
    else 0
  end
$$;
grant execute on function playlist_save_count(uuid) to authenticated;

-- ───────── Tên hiển thị: 1–50 ký tự ─────────
-- dọn dữ liệu cũ trước khi thêm ràng buộc
update profiles set display_name = left(btrim(display_name), 50) where char_length(btrim(display_name)) not between 1 and 50 and btrim(display_name) <> '';
update profiles set display_name = left(split_part(email, '@', 1), 50) where btrim(display_name) = '';

alter table profiles drop constraint if exists profiles_display_name_len;
alter table profiles add constraint profiles_display_name_len check (char_length(btrim(display_name)) between 1 and 50);

-- đăng ký mới: tên từ Google / email có thể dài hơn 50 hoặc rỗng → cắt / thay bằng phần trước @ để không làm hỏng việc tạo tài khoản
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, display_name) values (
    new.id, new.email,
    left(coalesce(
      nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data->>'name'), ''),
      split_part(new.email, '@', 1)
    ), 50)
  );
  return new;
end $$;
