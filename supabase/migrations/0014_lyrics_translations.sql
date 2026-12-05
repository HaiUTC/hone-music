-- Hone: bản dịch lyrics dùng chung (Plan 6 bước 6). Mỗi (bài, ngôn ngữ) chỉ tốn AI MỘT lần cho mọi người dùng.
-- Chạy sau 0013. Chạy lại nhiều lần được (if not exists / drop policy if exists). Chỉ THÊM bảng mới, không đụng bảng cũ.
-- Ghi dữ liệu CHỈ qua server (service role, sau khi route đã xác thực + kiểm Premium): bảng không có policy insert/update/delete.
-- source_hash = sha256 của lyrics gốc lúc dịch: admin sửa lyrics → băm khác → bản dịch cũ coi như hết hạn và được dịch lại (hàng cũ bị ghi đè).

create table if not exists lyrics_translations (
  track_id uuid not null references tracks on delete cascade,
  lang text not null check (lang in ('vi', 'en', 'ja', 'ko', 'zh', 'es')),
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) <= 300), -- lines[i] = bản dịch của dòng i ("" cho dòng trống)
  model text,
  source_hash text not null,
  created_at timestamptz not null default now(),
  primary key (track_id, lang)
);

alter table lyrics_translations enable row level security;
-- đọc được khi đọc được bài (RLS của tracks tự áp dụng: bài Suno private của người khác không lộ bản dịch)
drop policy if exists "lyrics translations read" on lyrics_translations;
create policy "lyrics translations read" on lyrics_translations for select to authenticated
  using (exists (select 1 from tracks t where t.id = track_id));

revoke all on lyrics_translations from anon;
revoke insert, update, delete, truncate on lyrics_translations from authenticated;
