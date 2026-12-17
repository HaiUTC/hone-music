-- Rhythm: Featured Charts — bảng xếp hạng tự động theo lượt nghe (Top Songs theo tuần, Top 50 theo ngày; Global / Vietnam).
-- Chạy sau 0019. Chạy lại nhiều lần được.
-- Admin chỉ bật bảng + chọn màu bìa; danh sách bài tính trực tiếp từ play_events khi mở trang.
-- "Vietnam" = bài của nghệ sĩ được admin đánh dấu là nghệ sĩ Việt.

alter table artists add column if not exists is_vietnamese boolean not null default false;

create table if not exists charts (
  period text not null check (period in ('day', 'week')),
  region text not null check (region in ('global', 'vn')),
  color text not null check (color in ('purple', 'blue', 'teal', 'red')),
  created_at timestamptz not null default now(),
  primary key (period, region)
);

alter table charts enable row level security;
drop policy if exists "charts read" on charts;
create policy "charts read" on charts for select to authenticated using (true);
drop policy if exists "charts admin write" on charts;
create policy "charts admin write" on charts for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on charts from anon;

-- play_events chỉ cho đọc sự kiện của chính mình, nên xếp hạng đi qua hàm security definer: chỉ trả id bài + số lượt, không lộ ai đã nghe.
-- Cửa sổ trượt: 24 giờ (day) hoặc 7 ngày (week). Chỉ nhạc manual (công khai). Hoà lượt → nhiều người nghe hơn đứng trên.
create or replace function chart_tracks(p_period text, p_region text)
returns table (track_id uuid, plays bigint)
language sql stable security definer set search_path = '' as $$
  select e.track_id, count(*)
  from public.play_events e
  join public.tracks t on t.id = e.track_id and t.source = 'manual'
  left join public.artists a on a.id = t.artist_id
  where e.counted
    and e.created_at > now() - case when p_period = 'day' then interval '1 day' else interval '7 days' end
    and (p_region = 'global' or (p_region = 'vn' and a.is_vietnamese))
  group by e.track_id
  order by count(*) desc, count(distinct e.user_id) desc, e.track_id
  limit 50
$$;

revoke all on function chart_tracks(text, text) from public, anon;
grant execute on function chart_tracks(text, text) to authenticated;
