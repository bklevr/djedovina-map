-- Djedovina · accounts: only approved addresses can register, and a signed-in account sees data only
-- while it is on the approved list (29 Dec 2026, asked for by David).
-- Before this, 19 policies let ANY signed-in account read and write every table directly. The app never
-- used them (it goes through map-data), so they are narrowed to the approved list, not relied on.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_team() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_user u where lower(u.email) = lower(auth.jwt() ->> 'email'))
$$;
create or replace function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_user u where lower(u.email) = lower(auth.jwt() ->> 'email') and u.role = 'owner')
$$;
revoke execute on function private.is_team(), private.is_owner() from public, anon;
grant execute on function private.is_team(), private.is_owner() to authenticated;

-- the 19 open policies: same tables, same commands, approved people only
do $$
declare p record;
begin
  for p in select tablename, policyname, cmd from pg_policies
           where schemaname = 'public' and roles = '{authenticated}' and qual = 'true' loop
    if p.cmd = 'SELECT' then
      execute format('alter policy %I on public.%I using ((select private.is_team()))', p.policyname, p.tablename);
    else
      execute format('alter policy %I on public.%I using ((select private.is_team())) with check ((select private.is_team()))', p.policyname, p.tablename);
    end if;
  end loop;
  -- emptying a table skips row security, so nobody but the server may do it
  for p in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and pg_get_userbyid(c.relowner) = current_user loop
    execute format('revoke truncate on public.%I from anon, authenticated', p.relname);
  end loop;
end $$;

-- Supabase Auth calls this before it creates an account (Authentication, Auth Hooks, Before User Created)
create or replace function public.hook_approved_signup(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.app_user u where lower(u.email) = lower(event -> 'user' ->> 'email')) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'address not approved'));
end $$;
revoke execute on function public.hook_approved_signup(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_approved_signup(jsonb) to supabase_auth_admin;

-- the Team screen: owner only
create or replace function public.team_list() returns table (email text, full_name text, role text, registered boolean, last_sign_in timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'owner only' using errcode = '42501'; end if;
  return query select u.email, u.full_name, u.role, a.email_confirmed_at is not null, a.last_sign_in_at
    from public.app_user u left join auth.users a on lower(a.email) = lower(u.email) order by u.role desc, u.email;
end $$;
create or replace function public.team_add(p_email text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare e text := lower(btrim(p_email));
begin
  if not private.is_owner() then raise exception 'owner only' using errcode = '42501'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'not an email address'; end if;
  if exists (select 1 from public.app_user u where lower(u.email) = e) then raise exception 'already approved'; end if;
  insert into public.app_user (email, full_name, role) values (e, coalesce(nullif(btrim(p_name), ''), e), 'member');
end $$;
create or replace function public.team_remove(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'owner only' using errcode = '42501'; end if;
  if lower(p_email) = lower(auth.jwt() ->> 'email') then raise exception 'you cannot remove yourself'; end if;
  delete from public.app_user u where lower(u.email) = lower(p_email);
end $$;
revoke execute on function public.team_list(), public.team_add(text, text), public.team_remove(text) from public, anon;
grant execute on function public.team_list(), public.team_add(text, text), public.team_remove(text) to authenticated;
-- The owner's two addresses were added in the same run (kept out of this public file).
