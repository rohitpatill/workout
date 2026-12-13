-- Which part of the body the person wants their training to emphasise. It is its own
-- question, not inferred from sex.
alter table public.fitness_profiles
  add column focus text not null default 'balanced'
  check (focus in ('balanced', 'lower', 'upper'));
