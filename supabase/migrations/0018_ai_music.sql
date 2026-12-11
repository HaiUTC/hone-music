-- Hone: nhạc AI do user tạo (kie.ai Music API) — xem history/plans/ai-music-plan.md.
-- Dùng lại bảng suno_jobs (đang trống) + tracks.source = 'suno' (nghĩa: "bài AI của user", giữ tên cũ để không đụng ràng buộc / RLS / hiển thị đã có).
-- Chạy trong Supabase SQL Editor. An toàn chạy lại nhiều lần.

-- Job: thêm tham số gốc, lỗi, thời điểm cập nhật; thêm trạng thái 'processing' (đang tải file về R2).
alter table suno_jobs
  add column if not exists params jsonb not null default '{}'::jsonb,
  add column if not exists error text,
  add column if not exists updated_at timestamptz not null default now();

alter table suno_jobs drop constraint if exists suno_jobs_status_check;
alter table suno_jobs add constraint suno_jobs_status_check check (status in ('pending', 'processing', 'done', 'failed'));

-- Mỗi job (một lần gọi kie.ai) ra tối đa 2 bài → bài trỏ về job, không phải ngược lại.
alter table tracks add column if not exists ai_job_id uuid references suno_jobs on delete set null;
create index if not exists tracks_ai_job_idx on tracks (ai_job_id);
create unique index if not exists suno_jobs_task_idx on suno_jobs (provider_task_id) where provider_task_id is not null;
create index if not exists suno_jobs_user_status_idx on suno_jobs (user_id, status);

-- Chỉ server (service role) được tạo / sửa job: user không tự chèn job để lách trần đồng thời. User vẫn ĐỌC được job của mình (policy "jobs read").
drop policy if exists "jobs insert" on suno_jobs;

-- Nhận việc hoàn tất job: đúng MỘT nơi (callback hoặc poll) thắng. Job 'pending' → 'processing'; job kẹt 'processing' quá 3 phút (hàm bị ngắt giữa chừng) được nhận lại.
create or replace function claim_ai_job(p_job uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update suno_jobs set status = 'processing', updated_at = now()
   where id = p_job and (status = 'pending' or (status = 'processing' and updated_at < now() - interval '3 minutes'));
  get diagnostics n = row_count;
  return n = 1;
end $$;
revoke execute on function claim_ai_job(uuid) from public, anon, authenticated;
grant execute on function claim_ai_job(uuid) to service_role;
