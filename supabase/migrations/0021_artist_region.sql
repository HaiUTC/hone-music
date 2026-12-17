-- Rhythm: quốc tịch nghệ sĩ chỉ có hai giá trị: 'vn' (Vietnam) hoặc 'global'.
-- Bảng xếp hạng Vietnam = bài của nghệ sĩ 'vn'; Global = mọi bài.
-- Thay cờ is_vietnamese của 0020. Chạy sau 0020, chạy lại được (không ghi đè lựa chọn admin đã sửa).

alter table artists add column if not exists region text check (region in ('vn', 'global'));
update artists set region = case when normalize(trim(name)) in (normalize('JustaTee'), normalize('Vũ')) then 'vn' else 'global' end
where region is null;
alter table artists alter column region set default 'global';
alter table artists alter column region set not null;

create or replace function chart_tracks(p_period text, p_region text)
returns table (track_id uuid, plays bigint)
language sql stable security definer set search_path = '' as $$
  select e.track_id, count(*)
  from public.play_events e
  join public.tracks t on t.id = e.track_id and t.source = 'manual'
  left join public.artists a on a.id = t.artist_id
  where e.counted
    and e.created_at > now() - case when p_period = 'day' then interval '1 day' else interval '7 days' end
    and (p_region = 'global' or (p_region = 'vn' and a.region = 'vn'))
  group by e.track_id
  order by count(*) desc, count(distinct e.user_id) desc, e.track_id
  limit 50
$$;

alter table artists drop column if exists is_vietnamese;
