-- Hone: thống kê lượt nghe + lượt mở link chia sẻ (K6) — bảng sự kiện, RPC ghi, RPC tổng hợp cho admin, admin_audit.
-- Chạy sau 0007 (và các migration 0008/0009 nếu có). Chạy lại nhiều lần được.
-- Ghi dữ liệu CHỈ qua record_play / record_share_visit (bảng không có policy insert/update/delete).
-- Xoá tài khoản → user_id / visitor_id / sharer_id thành NULL (số tổng giữ, danh tính mất).

-- ───────── Bảng ─────────
-- 1 dòng = 1 phiên nghe 1 bài (ghi khi phiên kết thúc). counted do SERVER tính: completed hoặc played_ms >= 60s.
create table if not exists play_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles on delete set null,
  track_id uuid not null references tracks on delete cascade,
  session_id uuid not null,
  played_ms int not null check (played_ms between 0 and 14400000),
  completed boolean not null default false,
  counted boolean not null,
  source_type text check (source_type in ('playlist', 'artist', 'liked', 'search', 'queue', 'other')),
  source_id uuid,
  created_at timestamptz not null default now(),
  unique (user_id, session_id) -- gửi lại / beacon trùng không nhân đôi
);

-- 1 dòng = 1 lượt MỞ link được chia sẻ bởi một người đã đăng nhập (không đếm lúc bấm nút Share)
create table if not exists share_events (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid references profiles on delete set null,
  sharer_id uuid references profiles on delete set null,
  entity_type text not null check (entity_type in ('track', 'artist', 'playlist')),
  entity_id uuid not null,
  created_at timestamptz not null default now()
);

-- Vết kiểm toán: mỗi lần admin xem lịch sử nghe của MỘT người (stats_user_listening)
create table if not exists admin_audit (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references profiles on delete set null,
  action text not null,
  target_user uuid references profiles on delete set null,
  created_at timestamptz not null default now()
);

-- ───────── Index ─────────
create index if not exists play_events_track_idx on play_events (track_id, created_at);
create index if not exists play_events_user_idx on play_events (user_id, created_at desc);
create index if not exists play_events_created_idx on play_events (created_at);
create index if not exists play_events_source_idx on play_events (source_type, source_id, created_at) where source_id is not null;
create index if not exists share_events_entity_idx on share_events (entity_type, entity_id, created_at);
create index if not exists share_events_visitor_idx on share_events (visitor_id, entity_type, entity_id, created_at desc);
create index if not exists share_events_sharer_idx on share_events (sharer_id, created_at);
create index if not exists admin_audit_created_idx on admin_audit (created_at desc);

-- ───────── RLS ─────────
-- chỉ đọc được sự kiện của mình (admin đọc hết). KHÔNG có policy insert/update/delete → ghi chỉ qua RPC security definer.
alter table play_events enable row level security;
alter table share_events enable row level security;
alter table admin_audit enable row level security;

drop policy if exists "play_events read" on play_events;
create policy "play_events read" on play_events for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "share_events read" on share_events;
create policy "share_events read" on share_events for select to authenticated
  using (visitor_id = auth.uid() or public.is_admin()); -- người chia sẻ KHÔNG đọc được ai đã mở link của mình

drop policy if exists "admin_audit read" on admin_audit;
create policy "admin_audit read" on admin_audit for select to authenticated using (public.is_admin());

-- thêm một lớp phòng thủ: Supabase mặc định cấp mọi quyền bảng cho anon / authenticated, thu lại phần ghi
revoke all on play_events, share_events, admin_audit from anon;
revoke insert, update, delete, truncate on play_events, share_events, admin_audit from authenticated;

-- ───────── Hàm nội bộ ─────────
-- Người gọi có đọc được bài không? (sao đúng policy "tracks read" của 0001; RPC security definer không đi qua RLS)
create or replace function is_readable_track(p_track uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tracks t
    where t.id = p_track and (t.source = 'manual' or t.is_public or t.owner_id = auth.uid() or public.is_admin())
  )
$$;

-- Playlist người gọi đọc được không? (sao đúng policy "playlists read" của 0002)
create or replace function is_readable_playlist(p_playlist uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.playlists p
    where p.id = p_playlist and (p.owner_id = auth.uid() or public.is_member(p.id) or p.is_public or p.is_featured or public.is_admin())
  )
$$;

-- Guard chung cho hàm thống kê: chỉ admin, khoảng thời gian hợp lệ và tối đa 400 ngày (chống truy vấn nặng)
create or replace function stats_assert(p_from timestamptz, p_to timestamptz) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if p_from is null or p_to is null or p_to <= p_from then raise exception 'invalid range'; end if;
  if p_to - p_from > interval '400 days' then raise exception 'range too large (max 400 days)'; end if;
end $$;

revoke all on function is_readable_track(uuid), is_readable_playlist(uuid), stats_assert(timestamptz, timestamptz) from public, anon, authenticated;

-- ───────── RPC ghi: record_play ─────────
-- Trả true nếu đã ghi. Bỏ qua (false) khi: phiên < 2s, bài không tồn tại / không đọc được, trùng session, quá 60 sự kiện / phút.
create or replace function record_play(
  p_track uuid, p_session uuid, p_played_ms int, p_completed boolean, p_source_type text, p_source_id uuid
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  dur int;
  ms int;
  is_counted boolean;
  stype text;
  n int;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_track is null or p_session is null or p_played_ms is null then return false; end if;
  if not public.is_readable_track(p_track) then return false; end if;

  -- khoá theo user: giới hạn tốc độ + "1 lượt / 60s" chính xác kể cả khi nhiều request đến cùng lúc
  perform pg_advisory_xact_lock(hashtextextended('play:' || uid::text, 0));

  -- gửi lại cùng phiên (retry / beacon trùng) → không ghi, không tính vào giới hạn
  if exists (select 1 from public.play_events where user_id = uid and session_id = p_session) then return false; end if;

  -- trần theo thời lượng bài (+5s); bài chưa có duration (0) thì chỉ chặn bằng trần 4 giờ
  select t.duration into dur from public.tracks t where t.id = p_track;
  ms := least(greatest(p_played_ms, 0), 14400000);
  if coalesce(dur, 0) > 0 then ms := least(ms, dur * 1000 + 5000); end if;
  if ms < 2000 then return false; end if; -- nhiễu

  select count(*) into n from public.play_events where user_id = uid and created_at > now() - interval '1 minute';
  if n >= 60 then return false; end if;

  is_counted := coalesce(p_completed, false) or ms >= 60000;
  -- mỗi (user, bài) tối đa 1 lượt tính / 60s: phiên sau vẫn lưu (tín hiệu nghe) nhưng không tính
  if is_counted and exists (
    select 1 from public.play_events
    where user_id = uid and track_id = p_track and counted and created_at > now() - interval '60 seconds'
  ) then is_counted := false; end if;

  stype := case when p_source_type in ('playlist', 'artist', 'liked', 'search', 'queue', 'other') then p_source_type else 'other' end;

  insert into public.play_events (user_id, track_id, session_id, played_ms, completed, counted, source_type, source_id)
  values (uid, p_track, p_session, ms, coalesce(p_completed, false), is_counted, stype,
          case when stype in ('playlist', 'artist') then p_source_id end)
  on conflict (user_id, session_id) do nothing;

  get diagnostics n = row_count;
  return n > 0;
end $$;

-- ───────── RPC ghi: record_share_visit ─────────
-- Người ĐÃ ĐĂNG NHẬP mở link ?ref=<sharer>. true nếu tính 1 lượt. Không tính: không có sharer, tự mở link của mình,
-- thực thể không tồn tại / không đọc được, đã tính trong 24h qua cho (người mở, thực thể), quá 60 lượt / giờ.
-- Sharer không tồn tại → vẫn tính nhưng lưu sharer_id = NULL.
create or replace function record_share_visit(p_type text, p_id uuid, p_sharer uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sharer uuid := p_sharer;
  ok boolean;
  n int;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_id is null or p_sharer is null or p_type is null then return false; end if;
  if p_sharer = uid then return false; end if;

  ok := case p_type
    when 'track' then public.is_readable_track(p_id)
    when 'artist' then exists (select 1 from public.artists where id = p_id)
    when 'playlist' then public.is_readable_playlist(p_id)
    else false
  end;
  if not ok then return false; end if;

  if not exists (select 1 from public.profiles where id = sharer) then sharer := null; end if;

  perform pg_advisory_xact_lock(hashtextextended('share:' || uid::text, 0));

  if exists (
    select 1 from public.share_events
    where visitor_id = uid and entity_type = p_type and entity_id = p_id and created_at > now() - interval '24 hours'
  ) then return false; end if;

  select count(*) into n from public.share_events where visitor_id = uid and created_at > now() - interval '1 hour';
  if n >= 60 then return false; end if;

  insert into public.share_events (visitor_id, sharer_id, entity_type, entity_id) values (uid, sharer, p_type, p_id);
  return true;
end $$;

-- ───────── RPC tổng hợp (chỉ admin) ─────────
-- Khoảng thời gian [p_from, p_to); bucket theo UTC (múi giờ của DB). "plays" = số phiên được tính; "skips" = phiên < 60s bỏ dở.
-- Xoá hàm cũ trước để chạy lại được kể cả khi đổi kiểu trả về.
drop function if exists stats_overview(timestamptz, timestamptz);
create function stats_overview(p_from timestamptz, p_to timestamptz)
returns table (plays bigint, listeners bigint, skips bigint, completions bigint, shares bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.stats_assert(p_from, p_to);
  return query
    select
      (select count(*) from public.play_events e where e.created_at >= p_from and e.created_at < p_to and e.counted),
      (select count(distinct e.user_id) from public.play_events e where e.created_at >= p_from and e.created_at < p_to and e.counted),
      (select count(*) from public.play_events e where e.created_at >= p_from and e.created_at < p_to and not e.counted and not e.completed),
      (select count(*) from public.play_events e where e.created_at >= p_from and e.created_at < p_to and e.completed),
      (select count(*) from public.share_events s where s.created_at >= p_from and s.created_at < p_to);
end $$;

-- Top theo track | artist | playlist (playlist: theo nguồn phát; bản ghi chưa có nguồn thì = 0).
drop function if exists stats_top(text, timestamptz, timestamptz, int);
create function stats_top(p_entity text, p_from timestamptz, p_to timestamptz, p_limit int default 20)
returns table (id uuid, plays bigint, listeners bigint, shares bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare lim int := least(greatest(coalesce(p_limit, 20), 1), 100);
begin
  perform public.stats_assert(p_from, p_to);
  if p_entity not in ('track', 'artist', 'playlist') then raise exception 'invalid entity'; end if;
  return query
    with p as (
      select
        case p_entity when 'track' then e.track_id when 'artist' then t.artist_id else e.source_id end as eid,
        count(*) filter (where e.counted) as plays,
        count(distinct e.user_id) filter (where e.counted) as listeners
      from public.play_events e
      left join public.tracks t on t.id = e.track_id
      where e.created_at >= p_from and e.created_at < p_to
        and (p_entity <> 'playlist' or (e.source_type = 'playlist' and e.source_id is not null))
      group by 1
    ),
    s as (
      select se.entity_id as eid, count(*) as shares
      from public.share_events se
      where se.entity_type = p_entity and se.created_at >= p_from and se.created_at < p_to
      group by 1
    )
    select coalesce(p.eid, s.eid), coalesce(p.plays, 0), coalesce(p.listeners, 0), coalesce(s.shares, 0)
    from p full join s on s.eid = p.eid
    where coalesce(p.eid, s.eid) is not null
    order by 2 desc, 4 desc, 1
    limit lim;
end $$;

-- Chuỗi theo ngày / tuần cho một thực thể (hoặc p_entity = 'all' → toàn hệ thống, p_id bỏ qua). Bucket trống = 0.
drop function if exists stats_series(text, uuid, timestamptz, timestamptz, text);
create function stats_series(p_entity text, p_id uuid, p_from timestamptz, p_to timestamptz, p_bucket text default 'day')
returns table (bucket timestamptz, plays bigint, listeners bigint, shares bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.stats_assert(p_from, p_to);
  if p_entity not in ('all', 'track', 'artist', 'playlist') then raise exception 'invalid entity'; end if;
  if p_entity <> 'all' and p_id is null then raise exception 'id required'; end if;
  if p_bucket not in ('day', 'week') then raise exception 'invalid bucket'; end if;
  return query
    with ev as (
      select e.created_at, e.user_id, e.counted
      from public.play_events e
      where e.created_at >= p_from and e.created_at < p_to
        and case p_entity
          when 'all' then true
          when 'track' then e.track_id = p_id
          when 'artist' then e.track_id in (select t.id from public.tracks t where t.artist_id = p_id)
          else e.source_type = 'playlist' and e.source_id = p_id
        end
    ),
    sh as (
      select se.created_at
      from public.share_events se
      where se.created_at >= p_from and se.created_at < p_to
        and (p_entity = 'all' or (se.entity_type = p_entity and se.entity_id = p_id))
    )
    select g.b,
           coalesce(pp.plays, 0), coalesce(pp.listeners, 0), coalesce(ss.shares, 0)
    from generate_series(
           date_trunc(p_bucket, p_from),
           date_trunc(p_bucket, p_to - interval '1 millisecond'),
           case p_bucket when 'week' then interval '1 week' else interval '1 day' end
         ) as g(b)
    left join (
      select date_trunc(p_bucket, ev.created_at) as b,
             count(*) filter (where ev.counted) as plays,
             count(distinct ev.user_id) filter (where ev.counted) as listeners
      from ev group by 1
    ) pp on pp.b = g.b
    left join (
      select date_trunc(p_bucket, sh.created_at) as b, count(*) as shares from sh group by 1
    ) ss on ss.b = g.b
    order by g.b;
end $$;

-- Lịch sử nghe của MỘT người (mới nhất trước) + tổng số phiên trong khoảng. Mỗi lần gọi ghi 1 dòng admin_audit.
drop function if exists stats_user_listening(uuid, timestamptz, timestamptz, int);
create function stats_user_listening(p_user uuid, p_from timestamptz, p_to timestamptz, p_limit int default 50)
returns table (track_id uuid, track_title text, played_at timestamptz, played_ms int, completed boolean, counted boolean, source_type text, source_id uuid, total bigint)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare lim int := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  perform public.stats_assert(p_from, p_to);
  if p_user is null then raise exception 'user required'; end if;
  insert into public.admin_audit (admin_id, action, target_user) values (auth.uid(), 'view_user_listening', p_user);
  return query
    select e.track_id, t.title, e.created_at, e.played_ms, e.completed, e.counted, e.source_type, e.source_id,
           count(*) over ()
    from public.play_events e
    left join public.tracks t on t.id = e.track_id
    where e.user_id = p_user and e.created_at >= p_from and e.created_at < p_to
    order by e.created_at desc
    limit lim;
end $$;

-- ───────── Quyền gọi ─────────
revoke all on function record_play(uuid, uuid, int, boolean, text, uuid) from public, anon;
revoke all on function record_share_visit(text, uuid, uuid) from public, anon;
revoke all on function stats_overview(timestamptz, timestamptz) from public, anon;
revoke all on function stats_top(text, timestamptz, timestamptz, int) from public, anon;
revoke all on function stats_series(text, uuid, timestamptz, timestamptz, text) from public, anon;
revoke all on function stats_user_listening(uuid, timestamptz, timestamptz, int) from public, anon;

grant execute on function record_play(uuid, uuid, int, boolean, text, uuid) to authenticated;
grant execute on function record_share_visit(text, uuid, uuid) to authenticated;
grant execute on function stats_overview(timestamptz, timestamptz) to authenticated;
grant execute on function stats_top(text, timestamptz, timestamptz, int) to authenticated;
grant execute on function stats_series(text, uuid, timestamptz, timestamptz, text) to authenticated;
grant execute on function stats_user_listening(uuid, timestamptz, timestamptz, int) to authenticated;
