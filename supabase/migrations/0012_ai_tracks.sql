-- Hone: dữ liệu AI cho bài hát (mood tag, embedding hồ sơ bài, embedding đoạn lyric) + RPC tìm theo vector. Chạy sau 0011. Chạy lại được.
-- Số chiều vector = 1536 (OpenAI text-embedding-3-small); khớp EMBED_DIM trong src/use-cases/ai-constants.ts (test-migration-dim kiểm).
-- Đổi model embedding = lập chỉ mục lại; mọi RPC chỉ so vector CÙNG `model`.
-- Ghi dữ liệu bằng service role (pipeline admin / backfill); user thường chỉ đọc.

set search_path = public, extensions;

create extension if not exists vector with schema extensions;

-- ───────── Bảng ─────────
-- Tag do LLM gắn (source 'llm') hoặc admin sửa tay (source 'admin' → pipeline KHÔNG ghi đè moods/energy/valence/genres).
create table if not exists public.track_ai_tags (
  track_id uuid primary key references public.tracks on delete cascade,
  moods text[] not null default '{}' check (cardinality(moods) <= 3 and moods <@ array['chill','sad','romantic','happy','energetic','focus','party','nostalgic','angry','dreamy']),
  energy real check (energy between 0 and 1),
  valence real check (valence between 0 and 1),
  genres text[] not null default '{}',
  language text,
  summary text check (char_length(summary) <= 300),
  themes text[] not null default '{}',
  source text not null default 'llm' check (source in ('llm', 'admin')),
  model text,
  content_hash text,
  tagged_at timestamptz not null default now()
);

-- Hồ sơ bài (tên + nghệ sĩ + tóm tắt + mood + chủ đề + đầu lời) → 1 vector / bài.
create table if not exists public.track_embeddings (
  track_id uuid primary key references public.tracks on delete cascade,
  embedding extensions.vector(1536) not null,
  model text not null,
  content_hash text,
  updated_at timestamptz not null default now()
);

-- Đoạn lyric 4–6 dòng gối nhau → mỗi đoạn 1 vector (tìm câu hát nhớ mang máng).
create table if not exists public.lyric_chunks (
  track_id uuid not null references public.tracks on delete cascade,
  idx int not null,
  content text not null,
  embedding extensions.vector(1536) not null,
  model text not null,
  primary key (track_id, idx)
);

-- HNSW cosine (1536 ≤ 2000 chiều nên index được). Catalog nhỏ thì quét toàn bảng vẫn nhanh; index để lớn lên.
create index if not exists track_embeddings_hnsw on public.track_embeddings using hnsw (embedding extensions.vector_cosine_ops);
create index if not exists lyric_chunks_hnsw on public.lyric_chunks using hnsw (embedding extensions.vector_cosine_ops);

-- ───────── RLS: chỉ đọc, và chỉ khi người đó đọc được bài (RLS của tracks tự áp dụng) ─────────
alter table public.track_ai_tags enable row level security;
alter table public.track_embeddings enable row level security;
alter table public.lyric_chunks enable row level security;

drop policy if exists "ai tags read" on public.track_ai_tags;
create policy "ai tags read" on public.track_ai_tags for select to authenticated
  using (exists (select 1 from public.tracks t where t.id = track_id));
drop policy if exists "ai embeddings read" on public.track_embeddings;
create policy "ai embeddings read" on public.track_embeddings for select to authenticated
  using (exists (select 1 from public.tracks t where t.id = track_id));
drop policy if exists "ai chunks read" on public.lyric_chunks;
create policy "ai chunks read" on public.lyric_chunks for select to authenticated
  using (exists (select 1 from public.tracks t where t.id = track_id));
-- không có policy ghi: chỉ service role ghi (bypass RLS)

-- ───────── RPC (security INVOKER: RLS vẫn lọc bài người gọi không được thấy) ─────────
-- match_tracks: bài gần vector cho trước nhất (cosine; similarity = 1 − khoảng cách, lớn = giống). CONTRACT cho plan 4 (smart queue).
create or replace function public.match_tracks(p_embedding extensions.vector, p_model text, p_limit int default 20, p_exclude uuid[] default '{}')
returns table (track_id uuid, similarity real)
language sql stable security invoker set search_path = public, extensions as $$
  select e.track_id, (1 - (e.embedding <=> p_embedding))::real
  from public.track_embeddings e
  where e.model = p_model and not (e.track_id = any (coalesce(p_exclude, '{}')))
  order by e.embedding <=> p_embedding
  limit greatest(coalesce(p_limit, 20), 0)
$$;

-- similar_tracks: bài gần một bài cho trước (dùng vector đã lưu của bài đó, không gọi AI). Bài gốc và p_exclude bị loại. CONTRACT cho plan 4.
create or replace function public.similar_tracks(p_track uuid, p_limit int default 20, p_exclude uuid[] default '{}')
returns table (track_id uuid, similarity real)
language sql stable security invoker set search_path = public, extensions as $$
  select e.track_id, (1 - (e.embedding <=> s.embedding))::real
  from public.track_embeddings s
  join public.track_embeddings e on e.model = s.model and e.track_id <> s.track_id
  where s.track_id = p_track and not (e.track_id = any (coalesce(p_exclude, '{}')))
  order by e.embedding <=> s.embedding
  limit greatest(coalesce(p_limit, 20), 0)
$$;

-- match_lyric_chunks: đoạn lyric gần vector cho trước nhất (một bài có thể xuất hiện nhiều đoạn; caller gộp theo bài).
create or replace function public.match_lyric_chunks(p_embedding extensions.vector, p_model text, p_limit int default 20)
returns table (track_id uuid, idx int, content text, similarity real)
language sql stable security invoker set search_path = public, extensions as $$
  select c.track_id, c.idx, c.content, (1 - (c.embedding <=> p_embedding))::real
  from public.lyric_chunks c
  where c.model = p_model
  order by c.embedding <=> p_embedding
  limit greatest(coalesce(p_limit, 20), 0)
$$;

revoke execute on function public.match_tracks(extensions.vector, text, int, uuid[]) from public, anon;
grant execute on function public.match_tracks(extensions.vector, text, int, uuid[]) to authenticated, service_role;
revoke execute on function public.similar_tracks(uuid, int, uuid[]) from public, anon;
grant execute on function public.similar_tracks(uuid, int, uuid[]) to authenticated, service_role;
revoke execute on function public.match_lyric_chunks(extensions.vector, text, int) from public, anon;
grant execute on function public.match_lyric_chunks(extensions.vector, text, int) to authenticated, service_role;

notify pgrst, 'reload schema';
