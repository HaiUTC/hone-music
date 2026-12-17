-- Rhythm: Artist Radio — lấy một nghệ sĩ làm gốc, trộn bài của họ với bài hợp mood của nghệ sĩ khác CÙNG quốc tịch (vn / global).
-- Chạy sau 0021 và 0012. Chạy lại được. Admin chỉ chọn nghệ sĩ + màu bìa; danh sách bài tính khi mở, không gọi AI (dùng vector + mood đã lưu).

set search_path = public, extensions;

create table if not exists public.radios (
  artist_id uuid primary key references public.artists on delete cascade,
  color text not null check (color in ('orange', 'purple', 'blue', 'lavender')),
  created_at timestamptz not null default now()
);
alter table public.radios enable row level security;
drop policy if exists "radios read" on public.radios;
create policy "radios read" on public.radios for select to authenticated using (true);
drop policy if exists "radios admin write" on public.radios;
create policy "radios admin write" on public.radios for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.radios from anon;

-- Thứ tự: 1 bài của nghệ sĩ gốc rồi 3 bài của người khác, lặp lại. Bài người khác xếp theo độ giống (cosine) với "trung bình"
-- các bài của nghệ sĩ gốc, cộng 0.2 nếu trùng mood; trừ dần 0.05 cho mỗi bài cùng một người để không dồn một nghệ sĩ.
-- Bài chưa lập chỉ mục AI vẫn vào radio nhưng đứng sau.
create or replace function public.radio_tracks(p_artist uuid, p_limit int default 50)
returns table (track_id uuid, pos int)
language sql stable security invoker set search_path = public, extensions as $$
  with own as (
    select t.id, row_number() over (order by t.created_at desc, t.id) as n
    from public.tracks t where t.artist_id = p_artist and t.source = 'manual'
    order by n limit 15
  ),
  mdl as (select e.model from public.track_embeddings e join own o on o.id = e.track_id order by e.updated_at desc limit 1),
  centroid as (select avg(e.embedding) as v from public.track_embeddings e join own o on o.id = e.track_id where e.model = (select model from mdl)),
  moods as (select array_agg(distinct m) as m from public.track_ai_tags g join own o on o.id = g.track_id cross join unnest(g.moods) as m),
  scored as (
    select t.id, t.artist_id, t.created_at,
      coalesce(1 - (e.embedding <=> (select v from centroid)), 0) + case when g.moods && (select m from moods) then 0.2 else 0 end as score
    from public.tracks t
    join public.artists a on a.id = t.artist_id and a.region = (select s.region from public.artists s where s.id = p_artist)
    left join public.track_embeddings e on e.track_id = t.id and e.model = (select model from mdl)
    left join public.track_ai_tags g on g.track_id = t.id
    where t.source = 'manual' and t.artist_id <> p_artist
  ),
  spread as (
    select id, created_at, score - 0.05 * (row_number() over (partition by artist_id order by score desc, created_at desc, id) - 1) as score from scored
  ),
  others as (select id, row_number() over (order by score desc, created_at desc, id) as n from spread),
  mixed as (
    select id, (n - 1) * 4 + 1 as slot from own
    union all
    select id, n + (n - 1) / 3 + 1 from others
  )
  select id, (row_number() over (order by slot))::int from mixed order by slot limit least(greatest(coalesce(p_limit, 50), 0), 100)
$$;

revoke execute on function public.radio_tracks(uuid, int) from public, anon;
grant execute on function public.radio_tracks(uuid, int) to authenticated, service_role;

notify pgrst, 'reload schema';
