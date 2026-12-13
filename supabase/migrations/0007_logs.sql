-- What people record day to day, synced from their devices.
--
--   day_logs   one row per person per day. `data` is the day's record as the app keeps it:
--              { sets: { exerciseId: [{ w, r, done }] }, meals: {}, supp: {}, water: 0 }.
--              It is a JSON document on purpose: new things to track can be added to it
--              without a schema change.
--   body_logs  one row per person per day of body measurements. Rows are never removed;
--              `deleted` marks an entry the person deleted, so other devices learn of it.
--
-- `updated_at` is always set by the server. Devices ask for "rows changed since the last
-- time I synced", so the server's clock is the only one that matters.
-- Private to the owner, and only once their access is approved.

create table public.day_logs (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  data jsonb not null check (jsonb_typeof(data) = 'object' and length(data::text) < 60000),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index day_logs_changed_idx on public.day_logs (user_id, updated_at);

create table public.body_logs (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  weight_kg numeric(5, 1) check (weight_kg between 20 and 400),
  waist_cm numeric(5, 1) check (waist_cm between 30 and 300),
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index body_logs_changed_idx on public.body_logs (user_id, updated_at);

create function private.touch_updated_at_always()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.touch_updated_at_always() from public, anon, authenticated;

create trigger day_logs_touch before insert or update on public.day_logs
  for each row execute function private.touch_updated_at_always();
create trigger body_logs_touch before insert or update on public.body_logs
  for each row execute function private.touch_updated_at_always();

alter table public.day_logs enable row level security;
alter table public.body_logs enable row level security;

revoke all on public.day_logs, public.body_logs from anon, authenticated;
grant select, insert, update on public.day_logs, public.body_logs to authenticated;

create policy "day_logs: owner reads" on public.day_logs for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_approved()));
create policy "day_logs: owner creates" on public.day_logs for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_approved()));
create policy "day_logs: owner updates" on public.day_logs for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_approved()))
  with check (user_id = (select auth.uid()) and (select private.is_approved()));

create policy "body_logs: owner reads" on public.body_logs for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_approved()));
create policy "body_logs: owner creates" on public.body_logs for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_approved()));
create policy "body_logs: owner updates" on public.body_logs for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_approved()))
  with check (user_id = (select auth.uid()) and (select private.is_approved()));
