-- Foods to avoid become a list of fixed choices instead of free text, so the diet builder
-- can act on them by rule: ["dairy", "peanuts", ...]. Earlier free-text answers are dropped.
alter table public.fitness_profiles drop column food_avoid;
alter table public.fitness_profiles
  add column food_avoid jsonb not null default '[]'::jsonb
  check (jsonb_typeof(food_avoid) = 'array' and jsonb_array_length(food_avoid) <= 20);
