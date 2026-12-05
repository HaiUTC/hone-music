-- Hone: billing (Stripe) + quyền Premium
-- Chạy sau 0007_library.sql. Idempotent: chạy lại nhiều lần vẫn an toàn.
-- Chỉ service role (webhook / Server Action) được ghi; user chỉ đọc dòng của mình.

-- ───────── Bảng ─────────
-- Khách hàng Stripe của user (tạo lần đầu khi bấm mua)
create table if not exists billing_customers (
  user_id uuid primary key references profiles on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);

-- Gói đăng ký — 1 gói / user. Trạng thái lấy từ Stripe (webhook / sync sau Checkout)
create table if not exists subscriptions (
  user_id uuid primary key references profiles on delete cascade,
  plan text not null check (plan in ('individual', 'family')),
  "interval" text not null check ("interval" in ('month', 'year')),
  status text not null,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  stripe_subscription_id text unique,
  last_event_at timestamptz, -- thời điểm của event đã áp dụng gần nhất → bỏ event cũ đến muộn
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Nhật ký event Stripe đã xử lý + chống xử lý trùng. Không policy → chỉ service role truy cập.
create table if not exists stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);

-- ───────── RLS ─────────
alter table billing_customers enable row level security;
alter table subscriptions enable row level security;
alter table stripe_events enable row level security;

drop policy if exists "billing_customers own read" on billing_customers;
create policy "billing_customers own read" on billing_customers for select to authenticated using (user_id = auth.uid());
drop policy if exists "subscriptions own read" on subscriptions;
create policy "subscriptions own read" on subscriptions for select to authenticated using (user_id = auth.uid());

-- không policy ghi; thu luôn quyền ghi ở tầng GRANT cho chắc (service role bỏ qua RLS và có quyền riêng)
revoke insert, update, delete on billing_customers, subscriptions from anon, authenticated;
revoke all on stripe_events from anon, authenticated;

-- ───────── Hàm ─────────
-- Gói này có đang cho Premium không? Khớp src/use-cases/premium-status.ts:
-- trialing / active, hoặc past_due còn trong 3 ngày ân hạn sau current_period_end.
create or replace function subscription_grants_premium(sub_status text, period_end timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select sub_status in ('trialing', 'active')
    or (sub_status = 'past_due' and period_end is not null and period_end + interval '3 days' > now())
$$;

-- Gói còn "sống" (dùng khi quyết định có cho sub khác id ghi đè không) — không tính ân hạn
create or replace function subscription_is_live(sub_status text)
returns boolean language sql immutable set search_path = '' as $$
  select sub_status in ('trialing', 'active', 'past_due')
$$;

-- is_premium(uid): admin luôn true; gói của mình còn hiệu lực; hoặc là thành viên Family của chủ có gói family hợp lệ.
-- Chống dò: user thường chỉ hỏi được về chính mình (admin / service role / SQL editor hỏi ai cũng được).
-- Lưu ý: PHẢI thu quyền execute của anon (bên dưới), vì anon cũng có auth.uid() = null.
create or replace function is_premium(uid uuid default auth.uid())
returns boolean language plpgsql stable security definer set search_path = public as $$
declare caller uuid := auth.uid();
begin
  if uid is null then return false; end if;
  if caller is not null and uid <> caller and not public.is_admin() then return false; end if;

  if exists (select 1 from public.profiles where id = uid and role = 'admin') then return true; end if;

  if exists (
    select 1 from public.subscriptions s
    where s.user_id = uid and public.subscription_grants_premium(s.status, s.current_period_end)
  ) then return true; end if;

  -- thành viên Family: chủ mất gói (hoặc hạ xuống Individual) → tự mất Premium, không cần job.
  -- family_members tạo ở 0009b_family.sql; chưa chạy migration đó thì bỏ qua (không lỗi).
  if to_regclass('public.family_members') is not null then
    if exists (
      select 1 from public.family_members fm
      join public.subscriptions s on s.user_id = fm.owner_id
      where fm.member_id = uid and s.plan = 'family'
        and public.subscription_grants_premium(s.status, s.current_period_end)
    ) then return true; end if;
  end if;

  return false;
end $$;

revoke execute on function is_premium(uuid) from public, anon;
grant execute on function is_premium(uuid) to authenticated, service_role;

-- Ghi snapshot gói từ Stripe — NGUYÊN TỬ, chỉ service role gọi (webhook / sync sau Checkout).
-- Quy tắc:
--  · cùng stripe_subscription_id (hoặc chưa có dòng): chỉ ghi nếu event không cũ hơn last_event_at (bỏ event đến muộn);
--  · khác id (user mua gói mới sau khi gói cũ kết thúc): ghi nếu gói mới còn sống hoặc gói đang lưu đã chết,
--    để event `deleted` muộn của gói CŨ không xoá Premium của gói MỚI.
-- Trả true nếu đã ghi, false nếu bỏ qua.
create or replace function apply_subscription_snapshot(
  p_user uuid, p_plan text, p_interval text, p_status text, p_period_end timestamptz,
  p_cancel_at_period_end boolean, p_sub_id text, p_event_at timestamptz
) returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into public.subscriptions as s
    (user_id, plan, "interval", status, current_period_end, cancel_at_period_end, stripe_subscription_id, last_event_at)
  values (p_user, p_plan, p_interval, p_status, p_period_end, p_cancel_at_period_end, p_sub_id, p_event_at)
  on conflict (user_id) do update set
    plan = excluded.plan,
    "interval" = excluded."interval",
    status = excluded.status,
    current_period_end = excluded.current_period_end,
    cancel_at_period_end = excluded.cancel_at_period_end,
    stripe_subscription_id = excluded.stripe_subscription_id,
    last_event_at = excluded.last_event_at,
    created_at = case when s.stripe_subscription_id is distinct from excluded.stripe_subscription_id then now() else s.created_at end, -- gói mới = lần đăng ký mới
    updated_at = now()
  where
    case
      when s.stripe_subscription_id is not distinct from excluded.stripe_subscription_id
        then s.last_event_at is null or s.last_event_at <= excluded.last_event_at
      else public.subscription_is_live(excluded.status) or not public.subscription_is_live(s.status)
    end;
  return found;
end $$;

revoke execute on function apply_subscription_snapshot(uuid, text, text, text, timestamptz, boolean, text, timestamptz) from public, anon, authenticated;
grant execute on function apply_subscription_snapshot(uuid, text, text, text, timestamptz, boolean, text, timestamptz) to service_role;
