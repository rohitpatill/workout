-- A plan with source 'original' is kept exactly as it was: its name and contents cannot be
-- edited (it can still be switched on or off). To change it, the app makes a copy.
create function private.protect_original_plan()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.source = 'original' and (new.data is distinct from old.data or new.name is distinct from old.name or new.source is distinct from old.source) then
    raise exception 'The original plan cannot be changed. Make a copy and edit the copy.' using errcode = '42501';
  end if;
  if new.user_id is distinct from old.user_id then
    raise exception 'A plan cannot be moved to another user' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger plans_protect_original
  before update on public.plans
  for each row execute function private.protect_original_plan();

revoke execute on function private.protect_original_plan() from public, anon, authenticated;
