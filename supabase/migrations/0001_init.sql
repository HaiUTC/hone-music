-- Hone: schema + RLS + triggers

-- ───────── Tables ─────────
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null,
  display_name text not null,
  avatar_key text,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

create table artists (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  bio text,
  image_key text,
  created_at timestamptz not null default now()
);

-- manual: nhạc admin (thuộc artist, luôn công khai) · suno: nhạc AI (thuộc user, mặc định private)
create table tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist_id uuid references artists on delete restrict, -- chặn xoá nghệ sĩ còn nhạc
  owner_id uuid references profiles on delete cascade,
  audio_key text not null,
  cover_key text,
  duration int not null default 0,
  source text not null check (source in ('manual', 'suno')),
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  check (
    (source = 'manual' and artist_id is not null and is_public) or
    (source = 'suno' and owner_id is not null and artist_id is null)
  )
);

create table playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles on delete cascade,
  name text not null,
  is_public boolean not null default false,
  is_featured boolean not null default false, -- admin bật để hiện ở Home
  created_at timestamptz not null default now()
);

create table playlist_tracks (
  playlist_id uuid references playlists on delete cascade,
  track_id uuid references tracks on delete cascade,
  added_at timestamptz not null default now(),
  primary key (playlist_id, track_id)
);

create table likes (
  user_id uuid references profiles on delete cascade,
  track_id uuid references tracks on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, track_id)
);

create table suno_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  prompt text not null,
  status text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  provider_task_id text,
  track_id uuid references tracks on delete set null,
  created_at timestamptz not null default now()
);

create index on tracks (artist_id);
create index on tracks (owner_id);
create index on playlists (owner_id);
create index on playlist_tracks (playlist_id, added_at);
create index on suno_jobs (user_id);

-- ───────── Helpers & triggers ─────────
create function is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

-- Tự tạo profile khi đăng ký (tên: Google name → phần trước @)
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, display_name) values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1))
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- Chặn user tự nâng quyền. auth.uid() null = SQL editor / service role → cho phép.
create function guard_role() returns trigger language plpgsql as $$
begin
  if new.role <> old.role and auth.uid() is not null and not is_admin() then
    raise exception 'only admin can change role';
  end if;
  return new;
end $$;
create trigger profiles_guard_role before update on profiles for each row execute function guard_role();

-- Chủ bài Suno chỉ được đổi is_public
create function guard_track_update() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and not is_admin()
     and (to_jsonb(new) - 'is_public') <> (to_jsonb(old) - 'is_public') then
    raise exception 'owner can only change is_public';
  end if;
  return new;
end $$;
create trigger tracks_guard_update before update on tracks for each row execute function guard_track_update();

-- ───────── RLS ─────────
alter table profiles enable row level security;
alter table artists enable row level security;
alter table tracks enable row level security;
alter table playlists enable row level security;
alter table playlist_tracks enable row level security;
alter table likes enable row level security;
alter table suno_jobs enable row level security;

-- profiles: chỉ xem được hồ sơ của mình (có email); người khác xem qua view public_profiles
create policy "profiles read" on profiles for select to authenticated using (id = auth.uid() or is_admin());
create policy "profiles update" on profiles for update to authenticated
  using (id = auth.uid() or is_admin()) with check (id = auth.uid() or is_admin());

create view public_profiles as select id, display_name, avatar_key from profiles;
grant select on public_profiles to authenticated;

-- artists
create policy "artists read" on artists for select to authenticated using (true);
create policy "artists admin write" on artists for all to authenticated using (is_admin()) with check (is_admin());

-- tracks: đọc nhạc admin, nhạc công khai, hoặc nhạc của mình. Suno được ghi bằng service role (webhook).
create policy "tracks read" on tracks for select to authenticated
  using (source = 'manual' or is_public or owner_id = auth.uid() or is_admin());
create policy "tracks admin insert" on tracks for insert to authenticated with check (is_admin());
create policy "tracks update" on tracks for update to authenticated
  using (owner_id = auth.uid() or is_admin()) with check (owner_id = auth.uid() or is_admin());
create policy "tracks delete" on tracks for delete to authenticated using (owner_id = auth.uid() or is_admin());

-- playlists: đọc nếu của mình / public / featured; is_featured chỉ admin được bật
create policy "playlists read" on playlists for select to authenticated
  using (owner_id = auth.uid() or is_public or is_featured or is_admin());
create policy "playlists insert" on playlists for insert to authenticated
  with check (owner_id = auth.uid() and (not is_featured or is_admin()));
create policy "playlists update" on playlists for update to authenticated
  using (owner_id = auth.uid() or is_admin()) with check ((owner_id = auth.uid() or is_admin()) and (not is_featured or is_admin()));
create policy "playlists delete" on playlists for delete to authenticated using (owner_id = auth.uid() or is_admin());

-- playlist_tracks: đọc theo quyền đọc playlist (RLS của playlists tự áp dụng), ghi chỉ chủ playlist
create policy "pt read" on playlist_tracks for select to authenticated
  using (exists (select 1 from playlists p where p.id = playlist_id));
create policy "pt write" on playlist_tracks for all to authenticated
  using (exists (select 1 from playlists p where p.id = playlist_id and (p.owner_id = auth.uid() or is_admin())))
  with check (exists (select 1 from playlists p where p.id = playlist_id and (p.owner_id = auth.uid() or is_admin())));

-- likes & suno_jobs: của riêng mình (webhook cập nhật suno_jobs bằng service role)
create policy "likes own" on likes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "jobs read" on suno_jobs for select to authenticated using (user_id = auth.uid());
create policy "jobs insert" on suno_jobs for insert to authenticated with check (user_id = auth.uid());
