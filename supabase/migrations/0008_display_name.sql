-- A name the person chooses for themselves, shown in the app and on shared workout cards.
-- The name from Google (full_name) is kept as it is; display_name is used when it is set.

alter table public.profiles
  add column display_name text
  constraint profiles_display_name_length check (display_name is null or char_length(display_name) between 1 and 30);

-- Sets the caller's own display name. An empty name clears it, which brings back the name
-- from Google. Like every other profile change, this goes through a function: profiles
-- has no direct write access.
create function public.set_display_name(p_name text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.profiles;
  cleaned text := nullif(btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'), '\s+', ' ', 'g')), '');
begin
  if char_length(cleaned) > 30 then
    raise exception 'A name can be at most 30 characters' using errcode = '22001';
  end if;
  update public.profiles
     set display_name = cleaned
   where id = (select auth.uid())
  returning * into result;
  if result.id is null then
    raise exception 'No profile for this user' using errcode = '42501';
  end if;
  return result;
end;
$$;

revoke execute on function public.set_display_name(text) from public, anon;
grant execute on function public.set_display_name(text) to authenticated;
