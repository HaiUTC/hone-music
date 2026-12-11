-- Hone: dọn nợ — (1) ảnh bìa ở trang mời playlist, (2) thống kê theo GIỜ VIỆT NAM, (3) chủ playlist tự thu hồi link mời / gỡ thành viên.
-- Chạy sau 0016. (0015 từng để dành cho plan 5, đã bỏ.) Chạy lại nhiều lần được. Không thêm bảng, không đổi dữ liệu.

-- ───────── (1) Xem trước lời mời playlist: thêm cover_key ─────────
-- Đổi kiểu trả về nên phải drop rồi tạo lại (create or replace không cho đổi cột). Tên admin vẫn hiện là "Hone" (xem 0006).
drop function if exists playlist_invite_preview(uuid);
create function playlist_invite_preview(invite uuid) returns table (id uuid, name text, owner_name text, cover_key text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, case when pr.role = 'admin' then 'Hone' else pr.display_name end, p.cover_key
  from public.playlist_invites i
  join public.playlists p on p.id = i.playlist_id
  join public.profiles pr on pr.id = p.owner_id
  where i.code = invite
$$;
revoke all on function playlist_invite_preview(uuid) from public, anon;
grant execute on function playlist_invite_preview(uuid) to authenticated;

-- ───────── (2) Thống kê theo giờ VN (UTC+7, không có giờ mùa hè) ─────────
-- Ngày / tuần bắt đầu 00:00 giờ VN (tuần bắt đầu thứ Hai). Phía app (src/use-cases/stats-range.ts) cắt khoảng đúng tại 00:00 giờ VN nên bucket đầu / cuối tròn ngày.
create or replace function stats_series(p_entity text, p_id uuid, p_from timestamptz, p_to timestamptz, p_bucket text default 'day')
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
           date_trunc(p_bucket, p_from, 'Asia/Ho_Chi_Minh'),
           date_trunc(p_bucket, p_to - interval '1 millisecond', 'Asia/Ho_Chi_Minh'),
           case p_bucket when 'week' then interval '1 week' else interval '1 day' end
         ) as g(b)
    left join (
      select date_trunc(p_bucket, ev.created_at, 'Asia/Ho_Chi_Minh') as b,
             count(*) filter (where ev.counted) as plays,
             count(distinct ev.user_id) filter (where ev.counted) as listeners
      from ev group by 1
    ) pp on pp.b = g.b
    left join (
      select date_trunc(p_bucket, sh.created_at, 'Asia/Ho_Chi_Minh') as b, count(*) as shares from sh group by 1
    ) ss on ss.b = g.b
    order by g.b;
end $$;

-- Wrapped: "ngày nghe nhiều nhất" tính theo ngày VN. (hoursUtc vẫn là giờ UTC: trình duyệt tự quy ra giờ địa phương.)
create or replace function user_wrapped(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare me uuid := auth.uid(); result jsonb;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_from is null or p_to is null or p_to <= p_from then raise exception 'invalid range'; end if;
  if p_to - p_from > interval '400 days' then raise exception 'range too large (max 400 days)'; end if;
  with ev as (
    select e.track_id, e.played_ms, e.counted, e.created_at, t.artist_id
    from public.play_events e
    left join public.tracks t on t.id = e.track_id
    where e.user_id = me and e.created_at >= p_from and e.created_at < p_to
  ),
  c as (select * from ev where counted)
  select jsonb_build_object(
    'minutes', coalesce((select round(sum(played_ms) / 60000.0) from ev), 0),
    'plays', (select count(*) from c),
    'tracks', (select count(distinct track_id) from c),
    'artists', (select count(distinct artist_id) from c where artist_id is not null),
    'topTracks', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'plays', x.plays) order by x.plays desc, x.title, x.id)
      from (select c.track_id as id, t.title, count(*) as plays from c join public.tracks t on t.id = c.track_id group by c.track_id, t.title order by 3 desc, 2, 1 limit 5) x
    ), '[]'::jsonb),
    'topArtists', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'plays', x.plays) order by x.plays desc, x.name, x.id)
      from (select a.id, a.name, count(*) as plays from c join public.artists a on a.id = c.artist_id group by a.id, a.name order by 3 desc, 2, 1 limit 5) x
    ), '[]'::jsonb),
    'hoursUtc', (
      select jsonb_agg(coalesce(h.n, 0) order by g.hr)
      from generate_series(0, 23) as g(hr)
      left join (select extract(hour from c.created_at at time zone 'UTC')::int as hr, count(*) as n from c group by 1) h on h.hr = g.hr
    ),
    'busiestDay', (
      select to_char(z.d, 'YYYY-MM-DD')
      from (select (c.created_at at time zone 'Asia/Ho_Chi_Minh')::date as d, count(*) as n from c group by 1 order by 2 desc, 1 limit 1) z
    ),
    'topMood', (
      select m.mood
      from (select mood, count(*) as n from c join public.track_ai_tags a on a.track_id = c.track_id, unnest(a.moods) as mood group by mood order by 2 desc, 1 limit 1) m
    )
  ) into result;
  return result;
end $$;

-- ───────── (3) Chủ playlist tự quản lý cộng tác viên ─────────
-- Trước đây chỉ admin gỡ được thành viên / đặt lại link. Hai hàm dưới chỉ cho CHỦ playlist (kiểm ở DB, không tin client).
-- Chủ không tự gỡ mình bằng hàm này (muốn rời: dùng leave_playlist như cũ → quyền chủ chuyển cho người vào sớm nhất).
create or replace function remove_playlist_member(pid uuid, uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare cur_owner uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select owner_id into cur_owner from public.playlists where id = pid for update;
  if not found then raise exception 'playlist_not_found'; end if;
  if cur_owner <> auth.uid() then raise exception 'not_owner'; end if;
  if uid = cur_owner then raise exception 'cannot_remove_owner'; end if;
  if not exists (select 1 from public.playlist_members where playlist_id = pid and user_id = uid) then raise exception 'not_a_member'; end if;
  delete from public.playlist_members where playlist_id = pid and user_id = uid;
end $$;

-- Đặt lại link mời: link cũ chết ngay, trả về mã mới cho chủ.
create or replace function reset_playlist_invite(pid uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare cur_owner uuid; new_code uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select owner_id into cur_owner from public.playlists where id = pid for update;
  if not found then raise exception 'playlist_not_found'; end if;
  if cur_owner <> auth.uid() then raise exception 'not_owner'; end if;
  insert into public.playlist_invites (playlist_id) values (pid)
    on conflict (playlist_id) do update set code = gen_random_uuid()
    returning code into new_code;
  return new_code;
end $$;

revoke all on function remove_playlist_member(uuid, uuid), reset_playlist_invite(uuid) from public, anon;
grant execute on function remove_playlist_member(uuid, uuid), reset_playlist_invite(uuid) to authenticated;
