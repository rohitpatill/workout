-- Accounts, access approval and admins.
--
-- Model
--   public.profiles      one row per signed-in user; `status` gates access, `role` marks admins
--   private.admin_emails emails that become admin the first time they sign in with Google
--
-- Rules
--   * Users can read their own profile; admins can read all. Nobody can write to the table
--     directly: every change goes through the functions below, which check who is calling.
--   * status: new -> pending (user asks) -> approved | rejected (admin decides).
--   * An admin cannot change their own role or access, so there is always at least one admin.

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table private.admin_emails (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  role text not null default 'user' check (role in ('user', 'admin')),
  status text not null default 'new' check (status in ('new', 'pending', 'approved', 'rejected')),
  requested_at timestamptz,
  decided_at timestamptz,
  decided_by uuid,
  disclaimer_version integer,
  disclaimer_accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index profiles_status_idx on public.profiles (status);

-- ---------------------------------------------------------------------------
-- Helpers used by policies and functions (not reachable through the API)
-- ---------------------------------------------------------------------------

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;

create function private.is_approved()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'approved');
$$;

revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on function private.is_admin(), private.is_approved() to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;

create policy "profiles: read own, admins read all" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

-- ---------------------------------------------------------------------------
-- Profile creation at sign-up
-- ---------------------------------------------------------------------------

-- Admin rights are only granted to a listed email when the account was created through
-- Google, whose emails are verified. An email-and-password sign-up cannot claim them.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_listed_admin boolean;
begin
  is_listed_admin :=
    new.raw_app_meta_data ->> 'provider' = 'google'
    and exists (select 1 from private.admin_emails where email = lower(new.email));

  insert into public.profiles (id, email, full_name, avatar_url, role, status, decided_at)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'),
    case when is_listed_admin then 'admin' else 'user' end,
    case when is_listed_admin then 'approved' else 'new' end,
    case when is_listed_admin then now() end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- What a signed-in user may do to their own profile
-- ---------------------------------------------------------------------------

create function public.accept_disclaimer(p_version integer)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.profiles;
begin
  update public.profiles
     set disclaimer_version = p_version, disclaimer_accepted_at = now()
   where id = (select auth.uid())
  returning * into result;
  if result.id is null then
    raise exception 'No profile for this user' using errcode = '42501';
  end if;
  return result;
end;
$$;

create function public.request_access()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.profiles;
begin
  update public.profiles
     set status = 'pending', requested_at = now()
   where id = (select auth.uid()) and status = 'new';
  select * into result from public.profiles where id = (select auth.uid());
  if result.id is null then
    raise exception 'No profile for this user' using errcode = '42501';
  end if;
  return result;
end;
$$;

-- ---------------------------------------------------------------------------
-- What an admin may do to other users
-- ---------------------------------------------------------------------------

create function private.require_admin_acting_on(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only an admin can do this' using errcode = '42501';
  end if;
  if p_user = (select auth.uid()) then
    raise exception 'You cannot change your own account here' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
end;
$$;

create function public.admin_set_status(p_user uuid, p_status text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.profiles;
begin
  perform private.require_admin_acting_on(p_user);
  if p_status not in ('approved', 'rejected') then
    raise exception 'Status must be approved or rejected' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles where id = p_user and role = 'admin') then
    raise exception 'Remove the admin role first' using errcode = '42501';
  end if;
  update public.profiles
     set status = p_status, decided_at = now(), decided_by = (select auth.uid())
   where id = p_user
  returning * into result;
  return result;
end;
$$;

create function public.admin_set_role(p_user uuid, p_role text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.profiles;
begin
  perform private.require_admin_acting_on(p_user);
  if p_role not in ('user', 'admin') then
    raise exception 'Role must be user or admin' using errcode = '22023';
  end if;
  -- Making someone an admin also approves them.
  update public.profiles
     set role = p_role,
         status = case when p_role = 'admin' then 'approved' else status end,
         decided_at = now(),
         decided_by = (select auth.uid())
   where id = p_user
  returning * into result;
  return result;
end;
$$;

-- Deletes the account and everything that belongs to it.
create function public.admin_remove_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_acting_on(p_user);
  if exists (select 1 from public.profiles where id = p_user and role = 'admin') then
    raise exception 'Remove the admin role first' using errcode = '42501';
  end if;
  delete from auth.users where id = p_user;
end;
$$;

revoke execute on function
  public.accept_disclaimer(integer),
  public.request_access(),
  public.admin_set_status(uuid, text),
  public.admin_set_role(uuid, text),
  public.admin_remove_user(uuid)
from public, anon;

grant execute on function
  public.accept_disclaimer(integer),
  public.request_access(),
  public.admin_set_status(uuid, text),
  public.admin_set_role(uuid, text),
  public.admin_remove_user(uuid)
to authenticated;

revoke execute on function private.require_admin_acting_on(uuid), private.handle_new_user() from public, anon, authenticated;
