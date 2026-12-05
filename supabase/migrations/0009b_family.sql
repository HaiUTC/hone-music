-- Hone: gói Family (chủ + tối đa 3 thành viên = 4 người)
-- Chạy sau 0008_billing.sql (cần bảng subscriptions). Idempotent.
-- Mọi thay đổi đi qua RPC security definer; không có policy ghi trực tiếp.
-- Mã lỗi (message của exception, app map sang chữ dễ hiểu ở src/use-cases/family-rules.ts):
--   not_authenticated · family_plan_required · invite_limit · invalid_invite · invite_used · invite_expired
--   own_family · family_inactive · already_in_family · family_full · not_a_member

-- ───────── Bảng ─────────
-- Mỗi user thuộc tối đa 1 gia đình (member_id là khoá chính); chủ không tự thêm mình
create table if not exists family_members (
  member_id uuid primary key references profiles on delete cascade,
  owner_id uuid not null references profiles on delete cascade,
  joined_at timestamptz not null default now(),
  check (member_id <> owner_id)
);
create index if not exists family_members_owner_idx on family_members (owner_id);

-- Link mời dùng một lần, hết hạn sau 7 ngày. used_by xoá theo user → dòng mời cũng mất, không bao giờ "sống lại"
create table if not exists family_invites (
  code uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references profiles on delete cascade
);
create index if not exists family_invites_owner_idx on family_invites (owner_id);

-- ───────── RLS ─────────
alter table family_members enable row level security;
alter table family_invites enable row level security;

-- chủ thấy cả gia đình mình; thành viên thấy dòng của mình
drop policy if exists "family_members read" on family_members;
create policy "family_members read" on family_members for select to authenticated
  using (owner_id = auth.uid() or member_id = auth.uid());
-- chỉ chủ thấy lời mời (mã mời không lộ cho ai khác)
drop policy if exists "family_invites read" on family_invites;
create policy "family_invites read" on family_invites for select to authenticated using (owner_id = auth.uid());

revoke insert, update, delete on family_members, family_invites from anon, authenticated;

-- ───────── RPC ─────────
-- Chủ tạo link mời: cần gói family hợp lệ; tối đa 3 lời mời chưa dùng / còn hạn. Trả về mã.
create or replace function create_family_invite() returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sub public.subscriptions; pending int; new_code uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  -- khoá dòng gói của chủ: hai lần bấm đồng thời không vượt giới hạn
  select * into sub from public.subscriptions where user_id = me for update;
  if not found or sub.plan <> 'family' or not public.subscription_grants_premium(sub.status, sub.current_period_end) then
    raise exception 'family_plan_required';
  end if;
  select count(*) into pending from public.family_invites where owner_id = me and used_by is null and expires_at > now();
  if pending >= 3 then raise exception 'invite_limit'; end if;
  insert into public.family_invites (owner_id) values (me) returning code into new_code;
  return new_code;
end $$;

-- Vào gia đình bằng mã. Trả về id chủ gia đình.
create or replace function join_family(invite_code uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); inv public.family_invites; sub public.subscriptions; n int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into inv from public.family_invites where code = invite_code for update; -- khoá link: một link không dùng được hai lần
  if not found then raise exception 'invalid_invite'; end if;
  if inv.used_by is not null then raise exception 'invite_used'; end if;
  if inv.expires_at <= now() then raise exception 'invite_expired'; end if;
  if inv.owner_id = me then raise exception 'own_family'; end if;
  -- khoá gói của chủ: nhiều người vào cùng lúc vẫn không vượt 3 thành viên
  select * into sub from public.subscriptions where user_id = inv.owner_id for update;
  if not found or sub.plan <> 'family' or not public.subscription_grants_premium(sub.status, sub.current_period_end) then
    raise exception 'family_inactive';
  end if;
  if exists (select 1 from public.family_members where member_id = me) then raise exception 'already_in_family'; end if;
  select count(*) into n from public.family_members where owner_id = inv.owner_id;
  if n >= 3 then raise exception 'family_full'; end if;
  insert into public.family_members (member_id, owner_id) values (me, inv.owner_id);
  update public.family_invites set used_by = me where code = inv.code;
  return inv.owner_id;
end $$;

-- Chủ gỡ một thành viên (trả lại chỗ)
create or replace function remove_family_member(member uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  delete from public.family_members where member_id = member and owner_id = auth.uid();
  if not found then raise exception 'not_a_member'; end if;
end $$;

-- Thành viên tự rời gia đình
create or replace function leave_family() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  delete from public.family_members where member_id = auth.uid();
  if not found then raise exception 'not_a_member'; end if;
end $$;

-- Xem trước lời mời cho trang /family/<code> (người chưa vào không đọc được bảng).
-- state: ok · used · expired · inactive (chủ hết gói) · full (đủ 4 người). Không có dòng = mã không tồn tại.
create or replace function family_invite_preview(invite_code uuid)
returns table (owner_name text, seats_left int, state text)
language sql stable security definer set search_path = public as $$
  select pr.display_name,
         greatest(0, 3 - (select count(*)::int from public.family_members m where m.owner_id = i.owner_id)),
         case
           when i.used_by is not null then 'used'
           when i.expires_at <= now() then 'expired'
           when not exists (
             select 1 from public.subscriptions s
             where s.user_id = i.owner_id and s.plan = 'family' and public.subscription_grants_premium(s.status, s.current_period_end)
           ) then 'inactive'
           when (select count(*) from public.family_members m where m.owner_id = i.owner_id) >= 3 then 'full'
           else 'ok'
         end
  from public.family_invites i
  join public.profiles pr on pr.id = i.owner_id
  where i.code = invite_code
$$;

-- RPC cho người đã đăng nhập; anon không gọi được
revoke execute on function create_family_invite() from public, anon;
revoke execute on function join_family(uuid) from public, anon;
revoke execute on function remove_family_member(uuid) from public, anon;
revoke execute on function leave_family() from public, anon;
revoke execute on function family_invite_preview(uuid) from public, anon;
grant execute on function create_family_invite() to authenticated;
grant execute on function join_family(uuid) to authenticated;
grant execute on function remove_family_member(uuid) to authenticated;
grant execute on function leave_family() to authenticated;
grant execute on function family_invite_preview(uuid) to authenticated;
