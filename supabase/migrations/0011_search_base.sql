-- Hone: search nền (bỏ dấu + tìm trong lyric + sai chính tả) và hạn mức AI theo ngày. Chạy sau 0010. Chạy lại được.
-- Không cần pgvector (để 0012). Dán cả file vào SQL Editor rồi Run.
--
-- Vì sao KHÔNG dùng extension `unaccent`: `unaccent()` chỉ STABLE (không dùng được trong cột sinh / index nếu không bọc lại),
-- và cách gọi phụ thuộc schema cài extension (Supabase: `extensions`). Bỏ dấu tiếng Việt chỉ cần chuẩn hoá NFD rồi xoá dấu tổ hợp
-- (U+0300–U+036F) + đ→d, bằng đúng các hàm có sẵn của Postgres (IMMUTABLE, không phụ thuộc schema nào) và KHỚP hàm TS `fold()`
-- (src/use-cases/filter-options.ts) từng ký tự. Cần Postgres ≥ 13 (hàm normalize), CSDL UTF-8: Supabase đều đạt.

set search_path = public, extensions;

create extension if not exists pg_trgm with schema extensions;

-- ───────── Hàm chuẩn hoá (IMMUTABLE: dùng được trong cột sinh + index) ─────────
-- fold_text: bỏ dấu, đ→d, chữ thường, gộp mọi khoảng trắng (cả xuống dòng) thành 1 dấu cách, cắt hai đầu.
create or replace function public.fold_text(p_text text) returns text
language sql immutable strict parallel safe set search_path = '' as $$
  select btrim(regexp_replace(
    lower(translate(regexp_replace(normalize(p_text, NFD), '[̀-ͯ]', '', 'g'), 'đĐ', 'dd')),
    '\s+', ' ', 'g'))
$$;

-- strip_lrc: bỏ mốc thời gian [mm:ss.xx], thẻ từng-từ <mm:ss.xx>, dòng meta [ti:..] [ar:..] (giữ xuống dòng giữa các dòng lời).
create or replace function public.strip_lrc(p_text text) returns text
language sql immutable strict parallel safe set search_path = '' as $$
  select btrim(regexp_replace(
    regexp_replace(
      regexp_replace(p_text, '^[ \t]*\[[A-Za-z]+:[^\]]*\][ \t]*$', '', 'gn'),
      '\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]', '', 'g'),
    '<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>', '', 'g'))
$$;

-- like_escape: thoát \ % _ để ghép câu truy vấn của user vào mẫu LIKE.
create or replace function public.like_escape(p_text text) returns text
language sql immutable strict parallel safe set search_path = '' as $$
  select replace(replace(replace(p_text, '\', '\\'), '%', '\%'), '_', '\_')
$$;

-- ───────── Cột lyric đã chuẩn hoá + chỉ mục trigram ─────────
-- Cột sinh tự động: chỉ đổi khi `lyrics` đổi → guard_track_update (0001) không bị ảnh hưởng (giá trị mới = giá trị cũ khi owner chỉ đổi is_public).
alter table public.tracks add column if not exists lyrics_fold text
  generated always as (public.fold_text(public.strip_lrc(lyrics))) stored;

create index if not exists tracks_title_fold_trgm on public.tracks using gin (public.fold_text(title) gin_trgm_ops);
create index if not exists tracks_lyrics_fold_trgm on public.tracks using gin (lyrics_fold gin_trgm_ops);
create index if not exists artists_name_fold_trgm on public.artists using gin (public.fold_text(name) gin_trgm_ops);
create index if not exists playlists_name_fold_trgm on public.playlists using gin (public.fold_text(name) gin_trgm_ops);

-- lyric_snippet: dòng lời chứa cụm tìm (so sánh sau fold). Không có dòng nào chứa cả cụm (cụm nằm vắt qua 2 dòng)
-- → dòng chứa từ đầu của cụm. Chỉ gọi cho các bài đã khớp lyric.
create or replace function public.lyric_snippet(p_lyrics text, p_q text) returns text
language sql immutable parallel safe set search_path = public, extensions as $$
  with q as (select public.fold_text(p_q) as f),
  l as (
    select btrim(x.line) as line, x.ord
    from regexp_split_to_table(public.strip_lrc(p_lyrics), E'\n') with ordinality as x(line, ord)
    where btrim(x.line) <> ''
  )
  select left(s.line, 160) from (
    select l.line, 1 as pri, l.ord from l, q
      where public.fold_text(l.line) like '%' || public.like_escape(q.f) || '%'
    union all
    select l.line, 2, l.ord from l, q
      where public.fold_text(l.line) like '%' || public.like_escape(split_part(q.f, ' ', 1)) || '%'
  ) s
  order by s.pri, s.ord
  limit 1
$$;

-- ───────── search_catalog: bài / nghệ sĩ / playlist ─────────
-- security INVOKER → RLS của tracks / artists / playlists vẫn lọc theo người gọi (bài Suno private của người khác không lọt).
-- rank: 0 trùng hẳn · 1 bắt đầu bằng · 2 chứa · 3 gần đúng (similarity ≥ 0.3 hoặc word_similarity ≥ 0.6: ngưỡng mặc định của pg_trgm,
-- dùng toán tử `%` / `<%` để GIN trigram dùng được; chỉ khi câu ≥ 3 ký tự) · 4 khớp lyric (chỉ bài, ≥ 3 ký tự; kèm snippet).
-- Câu < 3 ký tự: chỉ rank 0–2. p_q bị cắt ≤ 100 ký tự. Mỗi loại tối đa p_* dòng, đã sắp theo rank → score giảm dần → tên.
create or replace function public.search_catalog(p_q text, p_songs int default 30, p_artists int default 20, p_playlists int default 20)
returns table (kind text, id uuid, rank int, score real, snippet text)
language plpgsql stable security invoker set search_path = public, extensions as $$
#variable_conflict use_column
declare
  q text := public.fold_text(left(coalesce(p_q, ''), 100));
  n int := char_length(q);
  pre text;
  pat text;
begin
  if n = 0 then return; end if;
  pre := public.like_escape(q) || '%';
  pat := '%' || public.like_escape(q) || '%';

  return query
  with a as (
    select ar.id,
      case when nm.f = q then 0 when nm.f like pre then 1 when nm.f like pat then 2 else 3 end as rank,
      greatest(similarity(nm.f, q), word_similarity(q, nm.f))::real as score
    from public.artists ar
    cross join lateral (select public.fold_text(ar.name) as f) nm
    where nm.f like pat or (n >= 3 and (nm.f % q or q <% nm.f))
    order by 2, 3 desc, ar.name
    limit greatest(p_artists, 0)
  ), t as (
    select tr.id, tr.lyrics,
      case when nm.f = q then 0 when nm.f like pre then 1 when nm.f like pat then 2
           when n >= 3 and (nm.f % q or q <% nm.f) then 3 else 4 end as rank,
      case when nm.f like pat or (n >= 3 and (nm.f % q or q <% nm.f))
           then greatest(similarity(nm.f, q), word_similarity(q, nm.f)) else 0 end::real as score
    from public.tracks tr
    cross join lateral (select public.fold_text(tr.title) as f) nm
    where nm.f like pat or (n >= 3 and (nm.f % q or q <% nm.f or tr.lyrics_fold like pat))
    order by 3, 4 desc, tr.title
    limit greatest(p_songs, 0)
  ), p as (
    select pl.id,
      case when nm.f = q then 0 when nm.f like pre then 1 when nm.f like pat then 2 else 3 end as rank,
      greatest(similarity(nm.f, q), word_similarity(q, nm.f))::real as score
    from public.playlists pl
    cross join lateral (select public.fold_text(pl.name) as f) nm
    where nm.f like pat or (n >= 3 and (nm.f % q or q <% nm.f))
    order by 2, 3 desc, pl.name
    limit greatest(p_playlists, 0)
  )
  select 'artist'::text, a.id, a.rank, a.score, null::text from a
  union all
  select 'song'::text, t.id, t.rank, t.score, case when t.rank = 4 then public.lyric_snippet(t.lyrics, q) end from t
  union all
  select 'playlist'::text, p.id, p.rank, p.score, null::text from p;
end $$;

-- ───────── suggest_correction: "Did you mean …?" ─────────
-- Tên bài / nghệ sĩ gần nhất theo trigram (similarity ≥ 0.3), không tính tên đã trùng hẳn sau fold. Tối đa 3 dòng, tốt nhất trước.
create or replace function public.suggest_correction(p_q text)
returns table (kind text, id uuid, name text, score real)
language plpgsql stable security invoker set search_path = public, extensions as $$
#variable_conflict use_column
declare
  q text := public.fold_text(left(coalesce(p_q, ''), 100));
begin
  if char_length(q) < 3 then return; end if;
  return query
  select c.kind, c.id, c.name, c.score
  from (
    select 'artist'::text as kind, ar.id, ar.name, similarity(public.fold_text(ar.name), q)::real as score
    from public.artists ar where public.fold_text(ar.name) % q
    union all
    select 'song'::text, tr.id, tr.title, similarity(public.fold_text(tr.title), q)::real
    from public.tracks tr where public.fold_text(tr.title) % q
  ) c
  where public.fold_text(c.name) <> q
  order by c.score desc, c.name
  limit 3;
end $$;

-- ───────── Hạn mức AI theo ngày (cho tính năng AI KHÁC; search không dùng) ─────────
create table if not exists public.ai_usage (
  user_id uuid not null references public.profiles on delete cascade,
  day date not null,
  kind text not null check (kind ~ '^[a-z_]{1,40}$'),
  count int not null default 0 check (count >= 0),
  primary key (user_id, day, kind)
);
alter table public.ai_usage enable row level security;
drop policy if exists "ai_usage own read" on public.ai_usage;
create policy "ai_usage own read" on public.ai_usage for select to authenticated using (user_id = auth.uid());
-- không có policy ghi: chỉ hàm consume_ai_quota (security definer) tăng bộ đếm

-- consume_ai_quota: tiêu 1 lượt của user đang đăng nhập trong ngày (UTC). Nguyên tử: upsert chỉ tăng khi count < p_limit
-- (ON CONFLICT … WHERE khoá hàng nên gọi song song không vượt hạn mức). Trả false khi hết lượt / chưa đăng nhập / tham số sai.
-- p_limit do server truyền; user gọi thẳng RPC chỉ làm bộ đếm của chính mình tăng nên không lách được hạn mức.
create or replace function public.consume_ai_quota(p_kind text, p_limit int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_count int;
begin
  if v_uid is null or p_limit is null or p_limit <= 0 or p_kind is null or p_kind !~ '^[a-z_]{1,40}$' then return false; end if;
  insert into public.ai_usage as u (user_id, day, kind, count)
  values (v_uid, (now() at time zone 'utc')::date, p_kind, 1)
  on conflict (user_id, day, kind) do update set count = u.count + 1 where u.count < p_limit
  returning u.count into v_count;
  return v_count is not null;
end $$;

-- ───────── Quyền gọi RPC ─────────
-- (fold_text / strip_lrc / like_escape / lyric_snippet giữ quyền mặc định: cột sinh + index chạy bằng quyền người ghi bài nên cần EXECUTE.)
revoke execute on function public.search_catalog(text, int, int, int) from public, anon;
grant execute on function public.search_catalog(text, int, int, int) to authenticated, service_role;
revoke execute on function public.suggest_correction(text) from public, anon;
grant execute on function public.suggest_correction(text) to authenticated, service_role;
revoke execute on function public.consume_ai_quota(text, int) from public, anon;
grant execute on function public.consume_ai_quota(text, int) to authenticated, service_role;

notify pgrst, 'reload schema';
