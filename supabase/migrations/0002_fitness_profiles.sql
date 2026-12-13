-- Onboarding answers: what the plan generator needs to know about a person.
--
-- This is health-related data, so it is private to its owner: only the owner can read or
-- write their row, and only once their access has been approved. Admins cannot read it.

create table public.fitness_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,

  sex text not null check (sex in ('male', 'female', 'unspecified')),
  birth_year integer not null check (birth_year between 1920 and 2100),
  height_cm numeric(5, 1) not null check (height_cm between 120 and 230),
  weight_kg numeric(5, 1) not null check (weight_kg between 30 and 250),

  goal text not null check (goal in ('fat_loss', 'muscle_gain', 'recomposition', 'general_fitness')),
  target_weight_kg numeric(5, 1) check (target_weight_kg between 30 and 250),
  timeline_months integer not null check (timeline_months in (3, 6, 12)),

  experience text not null check (experience in ('new', 'some', 'returning', 'active')),
  days_per_week integer not null check (days_per_week between 2 and 6),
  session_minutes integer not null check (session_minutes in (30, 45, 60, 90)),
  equipment text not null check (equipment in ('gym', 'dumbbells', 'none')),

  -- [{ "area": "knee", "side": "left" | "right" | "both", "status": "cleared" | "mild" | "painful" }]
  injuries jsonb not null default '[]'::jsonb check (jsonb_typeof(injuries) = 'array' and jsonb_array_length(injuries) <= 20),
  -- ["heart", "diabetes", ...]; empty means the person reported none
  health_flags jsonb not null default '[]'::jsonb check (jsonb_typeof(health_flags) = 'array' and jsonb_array_length(health_flags) <= 20),

  diet text not null check (diet in ('veg', 'egg', 'nonveg', 'vegan')),
  food_avoid text not null default '' check (char_length(food_avoid) <= 300),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger fitness_profiles_touch
  before update on public.fitness_profiles
  for each row execute function private.touch_updated_at();

revoke execute on function private.touch_updated_at() from public, anon, authenticated;

alter table public.fitness_profiles enable row level security;

revoke all on public.fitness_profiles from anon, authenticated;
grant select, insert, update on public.fitness_profiles to authenticated;

create policy "fitness: owner reads" on public.fitness_profiles
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_approved()));

create policy "fitness: owner creates" on public.fitness_profiles
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_approved()));

create policy "fitness: owner updates" on public.fitness_profiles
  for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_approved()))
  with check (user_id = (select auth.uid()) and (select private.is_approved()));
