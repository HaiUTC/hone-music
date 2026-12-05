-- Hone: Plan 7 — người đăng ký (admin đọc), công cụ quản trị (gỡ thành viên / thu hồi link), Wrapped.
-- Chạy sau 0014. (0015 để dành cho plan 5 đang tạm dừng.) Chạy lại nhiều lần được. Không thêm bảng mới, chỉ một cột nhật ký.
-- Mọi hàm admin_* tự kiểm is_admin() ở DB và ghi một dòng admin_audit. Mã mời Family / playlist KHÔNG BAO GIỜ trả về cho admin:
--   gỡ link Family tính theo CHỦ gia đình, đặt lại link playlist chỉ đổi mã (không trả mã).

-- ───────── Nhật ký: thêm chi tiết (vd. id playlist) ─────────
alter table admin_audit add column if not exists detail text;

-- ───────── Admin đọc được gói đăng ký + thành viên Family (không có bí mật) ─────────
drop policy if exists "subscriptions admin read" on subscriptions;
create policy "subscriptions admin read" on subscriptions for select to authenticated using (public.is_admin());
drop policy if exists "family_members admin read" on family_members;
create policy "family_members admin read" on family_members for select to authenticated using (public.is_admin());

-- ───────── Playlist: gỡ thành viên ─────────
-- Chủ bị gỡ → quyền chủ chuyển cho người vào sớm nhất. Chỉ còn 1 thành viên → không gỡ (dùng chức năng xoá playlist).
create or replace function admin_remove_playlist_member(pid uuid, uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare cur_owner uuid; n int;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select owner_id into cur_owner from public.playlists where id = pid for update; -- khoá playlist: hai lần gỡ đồng thời không bỏ trống playlist
  if not found then raise exception 'playlist_not_found'; end if;
  if not exists (select 1 from public.playlist_members where playlist_id = pid and user_id = uid) then raise exception 'not_a_member'; end if;
  select count(*) into n from public.playlist_members where playlist_id = pid;
  if n <= 1 then raise exception 'last_member'; end if;
  delete from public.playlist_members where playlist_id = pid and user_id = uid;
  if cur_owner = uid then
    update public.playlists set owner_id = (select user_id from public.playlist_members where playlist_id = pid order by joined_at, user_id limit 1) where id = pid;
  end if;
  insert into public.admin_audit (admin_id, action, target_user, detail) values (auth.uid(), 'remove_playlist_member', uid, pid::text);
end $$;

-- ───────── Playlist: đặt lại link mời (link cũ chết ngay) ─────────
create or replace function admin_reset_playlist_invite(pid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if not exists (select 1 from public.playlists where id = pid) then raise exception 'playlist_not_found'; end if;
  insert into public.playlist_invites (playlist_id) values (pid)
    on conflict (playlist_id) do update set code = gen_random_uuid();
  insert into public.admin_audit (admin_id, action, detail) values (auth.uid(), 'reset_playlist_invite', pid::text);
end $$;

-- ───────── Family: gỡ thành viên (trả lại chỗ) ─────────
create or replace function admin_remove_family_member(member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare fam_owner uuid;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  delete from public.family_members where member_id = member returning owner_id into fam_owner;
  if not found then raise exception 'not_a_member'; end if;
  insert into public.admin_audit (admin_id, action, target_user, detail) values (auth.uid(), 'remove_family_member', member, fam_owner::text);
end $$;

-- ───────── Family: thu hồi mọi link mời chưa dùng của một chủ gia đình. Trả số link đã thu hồi ─────────
create or replace function admin_revoke_family_invites(fam_owner uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  delete from public.family_invites where owner_id = fam_owner and used_by is null;
  get diagnostics n = row_count;
  insert into public.admin_audit (admin_id, action, target_user, detail) values (auth.uid(), 'revoke_family_invites', fam_owner, n::text);
  return n;
end $$;

-- Số link mời Family còn hiệu lực (chưa dùng, chưa hết hạn) của từng chủ — KHÔNG trả mã
create or replace function admin_family_invite_counts() returns table (owner_id uuid, pending int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query select i.owner_id, count(*)::int from public.family_invites i where i.used_by is null and i.expires_at > now() group by i.owner_id;
end $$;

-- ───────── Wrapped của CHÍNH người gọi (security invoker: RLS chỉ cho đọc sự kiện của mình; không nhận user_id) ─────────
-- [p_from, p_to), tối đa 400 ngày. Xếp hạng chỉ tính lượt "counted" (≥ 60 giây hoặc hết bài); tổng phút tính từ mọi lượt nghe.
-- hoursUtc = số lượt theo giờ UTC (trình duyệt tự quy ra giờ địa phương). Trả jsonb.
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
      from (select (c.created_at at time zone 'UTC')::date as d, count(*) as n from c group by 1 order by 2 desc, 1 limit 1) z
    ),
    'topMood', (
      select m.mood
      from (select mood, count(*) as n from c join public.track_ai_tags a on a.track_id = c.track_id, unnest(a.moods) as mood group by mood order by 2 desc, 1 limit 1) m
    )
  ) into result;
  return result;
end $$;

-- ───────── Quyền gọi ─────────
revoke all on function admin_remove_playlist_member(uuid, uuid), admin_reset_playlist_invite(uuid), admin_remove_family_member(uuid),
  admin_revoke_family_invites(uuid), admin_family_invite_counts(), user_wrapped(timestamptz, timestamptz) from public, anon;
grant execute on function admin_remove_playlist_member(uuid, uuid), admin_reset_playlist_invite(uuid), admin_remove_family_member(uuid),
  admin_revoke_family_invites(uuid), admin_family_invite_counts(), user_wrapped(timestamptz, timestamptz) to authenticated;
