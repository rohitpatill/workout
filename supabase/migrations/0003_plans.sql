-- Workout plans. A user can keep several and marks one as active.
--
--   source   'original'  a plan made by hand before plans were stored (kept exactly as is)
--            'custom'    built or adjusted by the user
--            'generated' produced by the plan generator from the onboarding answers
--   data     { version, warmup: [item], days: [{ id, dow, short, name, focus, items: [item] }],
--              notes: [text], loads: { exerciseId: { kg, per, step, ... } } }
--            item = { ex, sets, reps, rest }
--
-- Private to the owner, and only once their access is approved.

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  source text not null check (source in ('original', 'custom', 'generated')),
  is_active boolean not null default false,
  data jsonb not null check (jsonb_typeof(data) = 'object' and length(data::text) < 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index plans_user_idx on public.plans (user_id);
-- At most one active plan per user.
create unique index plans_one_active_idx on public.plans (user_id) where is_active;

create trigger plans_touch
  before update on public.plans
  for each row execute function private.touch_updated_at();

-- Keep the number of plans per user bounded.
create function private.limit_plans()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.plans where user_id = new.user_id) >= 20 then
    raise exception 'You can keep at most 20 plans. Delete one first.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger plans_limit
  before insert on public.plans
  for each row execute function private.limit_plans();

revoke execute on function private.limit_plans() from public, anon, authenticated;

alter table public.plans enable row level security;

revoke all on public.plans from anon, authenticated;
grant select, insert, update, delete on public.plans to authenticated;

create policy "plans: owner reads" on public.plans
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_approved()));

create policy "plans: owner creates" on public.plans
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_approved()));

create policy "plans: owner updates" on public.plans
  for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_approved()))
  with check (user_id = (select auth.uid()) and (select private.is_approved()));

create policy "plans: owner deletes" on public.plans
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select private.is_approved()));

-- Switch the active plan in one step. Runs with the caller's own rights, so the policies
-- above still decide which rows it can touch.
create function public.activate_plan(p_plan uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.plans where id = p_plan and user_id = (select auth.uid())) then
    raise exception 'Plan not found' using errcode = 'P0002';
  end if;
  update public.plans set is_active = false where user_id = (select auth.uid()) and is_active and id <> p_plan;
  update public.plans set is_active = true where id = p_plan and user_id = (select auth.uid());
end;
$$;

revoke execute on function public.activate_plan(uuid) from public, anon;
grant execute on function public.activate_plan(uuid) to authenticated;
