-- Djedovina · agencies (Temelj Office) and briefings (2 Jan 2027, asked for by David)
-- 1. An agency's people are NOT team members: public.app_user opens everything, agency_person opens one agency.
-- 2. The team never reads an agency's clients through the app, only counts per step (office_progress).
--    Whoever administers the database itself can still read every table: this is a rule of the app, not encryption.
-- 3. Briefings and guides: nobody touches the tables, the functions decide. Right answers never leave before a check.

create table if not exists public.agency (
  id uuid primary key default gen_random_uuid(), name text not null unique check (length(name) between 1 and 120),
  ours boolean not null default false, licensed boolean not null default false, created_at timestamptz not null default now());
create table if not exists public.agency_person (
  email text primary key check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'), agency_id uuid not null references public.agency(id) on delete cascade,
  full_name text not null default '', added_at timestamptz not null default now());
create table if not exists public.building (
  id uuid primary key default gen_random_uuid(), name text not null unique check (length(name) between 1 and 120), place text not null default '',
  site_id uuid unique references public.site_draft(id) on delete set null, agency_id uuid references public.agency(id) on delete set null,
  builder_signed boolean not null default false, permit_final boolean not null default false, created_at timestamptz not null default now());
create table if not exists public.building_home (
  id uuid primary key default gen_random_uuid(), building_id uuid not null references public.building(id) on delete cascade,
  label text not null check (length(label) between 1 and 40), floor text not null default '', rooms text not null default '',
  size_m2 numeric(8,2) check (size_m2 > 0), price_eur numeric(12,2) check (price_eur >= 0), unique (building_id, label));
create table if not exists public.agency_client (
  id uuid primary key default gen_random_uuid(), agency_id uuid not null references public.agency(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120), phone text not null default '', email text not null default '', lang text not null default '', country text not null default '',
  source text not null default '', wants text not null default '', contact_ok boolean not null default false, contact_ok_at timestamptz,
  building_id uuid references public.building(id) on delete set null, home_id uuid references public.building_home(id) on delete set null,
  step int not null default 1 check (step between 1 and 8), closed boolean not null default false, checks jsonb not null default '{}' check (jsonb_typeof(checks) = 'object' and pg_column_size(checks) < 8000),
  next_step text not null default '', next_on date, created_by text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists agency_client_agency_idx on public.agency_client (agency_id, step);
create unique index if not exists agency_client_one_per_home on public.agency_client (home_id) where home_id is not null and step >= 4 and not closed;
create table if not exists public.client_log (
  id bigint generated always as identity primary key, client_id uuid not null references public.agency_client(id) on delete cascade,
  at timestamptz not null default now(), by_email text not null default '', kind text not null check (kind in ('note', 'call', 'visit', 'step')), body text not null check (length(body) between 1 and 2000));
create index if not exists client_log_client_idx on public.client_log (client_id, at desc);
create table if not exists public.plot_note (
  id uuid primary key default gen_random_uuid(), agency_id uuid not null references public.agency(id) on delete cascade, place text not null default '', plot_no text not null check (length(plot_no) between 1 and 40),
  fact text not null check (fact in ('mandate', 'wants_to_sell', 'knows_owner', 'sold', 'says_no')), note text not null default '' check (length(note) <= 1000), shared boolean not null default false,
  by_email text not null default '', at timestamptz not null default now());

create or replace function private.my_agency() returns uuid language sql stable security definer set search_path = '' as $$
  select p.agency_id from public.agency_person p where p.email = lower(auth.jwt() ->> 'email') $$;
create or replace function private.my_client(p uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.agency_client c where c.id = p and c.agency_id = private.my_agency()) $$;
create or replace function private.my_building(p uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.building b where b.id = p and b.agency_id = private.my_agency()) $$;
revoke execute on function private.my_agency(), private.my_client(uuid), private.my_building(uuid) from public, anon;
grant execute on function private.my_agency(), private.my_client(uuid), private.my_building(uuid) to authenticated;

-- who, when, and the gates: decided here, never in the browser
create or replace function private.client_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.agency; b public.building; me text := lower(auth.jwt() ->> 'email');
begin
  if tg_op = 'INSERT' then new.agency_id := private.my_agency(); new.created_by := coalesce(me, ''); new.created_at := now();
  else new.agency_id := old.agency_id; new.created_by := old.created_by; new.created_at := old.created_at; end if;
  if new.agency_id is null then raise exception 'not in an agency' using errcode = '42501'; end if;
  new.updated_at := now();
  new.contact_ok_at := case when not new.contact_ok then null when tg_op = 'UPDATE' and old.contact_ok then old.contact_ok_at else now() end;
  select * into a from public.agency where id = new.agency_id;
  if new.building_id is not null then
    select * into b from public.building where id = new.building_id;
    if b.agency_id is distinct from new.agency_id and (tg_op = 'INSERT' or new.building_id is distinct from old.building_id) then raise exception 'that building is not given to your agency' using errcode = '42501'; end if;
  end if;
  if new.home_id is not null and not exists (select 1 from public.building_home h where h.id = new.home_id and h.building_id = new.building_id) then raise exception 'that home is not in the building'; end if;
  if tg_op = 'INSERT' or new.step > old.step then
    if new.step >= 2 and not new.contact_ok then raise exception 'save their yes to being contacted first'; end if;
    if new.step >= 4 and new.home_id is null then raise exception 'choose a home first'; end if;
    if new.step >= 5 and not a.licensed then raise exception 'locked: the agency is not marked as licensed'; end if;
    if new.step >= 5 and not coalesce(b.builder_signed, false) then raise exception 'locked: the builder has not signed the agreement'; end if;
    if new.step >= 6 and not coalesce(b.permit_final, false) then raise exception 'locked: the final building permit is not on file'; end if;
  end if;
  return new;
end $$;
create or replace function private.client_step_log() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then insert into public.client_log (client_id, by_email, kind, body) values (new.id, new.created_by, 'step', 'Added at step ' || new.step);
  elsif new.step <> old.step or new.closed <> old.closed then
    insert into public.client_log (client_id, by_email, kind, body) values (new.id, coalesce(lower(auth.jwt() ->> 'email'), ''), 'step', case when new.closed and not old.closed then 'Closed at step ' || new.step when old.closed and not new.closed then 'Opened again' else 'Step ' || old.step || ' to ' || new.step end);
  end if; return null;
end $$;
create or replace function private.office_stamp() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.by_email := coalesce(lower(auth.jwt() ->> 'email'), ''); new.at := now();
  if tg_table_name = 'plot_note' then new.agency_id := coalesce(private.my_agency(), new.agency_id); end if;
  return new;
end $$;
-- our own people can never be entered in a partner agency, and a partner can never be turned into "ours"
create or replace function private.person_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.app_user u where lower(u.email) = new.email) and not exists (select 1 from public.agency a where a.id = new.agency_id and a.ours) then
    raise exception 'a team member cannot be added to a partner agency'; end if;
  return new;
end $$;
create or replace function private.agency_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin new.ours := old.ours; return new; end $$;
revoke execute on function private.client_guard(), private.client_step_log(), private.office_stamp(), private.person_guard(), private.agency_guard() from public, anon, authenticated;
drop trigger if exists agency_person_guard on public.agency_person;
create trigger agency_person_guard before insert or update on public.agency_person for each row execute function private.person_guard();
drop trigger if exists agency_keep_ours on public.agency;
create trigger agency_keep_ours before update on public.agency for each row execute function private.agency_guard();
drop trigger if exists agency_client_guard on public.agency_client;
create trigger agency_client_guard before insert or update on public.agency_client for each row execute function private.client_guard();
drop trigger if exists agency_client_steps on public.agency_client;
create trigger agency_client_steps after insert or update on public.agency_client for each row execute function private.client_step_log();
drop trigger if exists client_log_stamp on public.client_log;
create trigger client_log_stamp before insert on public.client_log for each row when (new.kind <> 'step') execute function private.office_stamp();
drop trigger if exists plot_note_stamp on public.plot_note;
create trigger plot_note_stamp before insert on public.plot_note for each row execute function private.office_stamp();

do $$ declare t text; begin
  foreach t in array array['agency', 'agency_person', 'building', 'building_home', 'agency_client', 'client_log', 'plot_note'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant select, insert, update, delete on public.agency, public.agency_person, public.building, public.building_home to authenticated;
grant select, insert, update, delete on public.agency_client to authenticated;
grant select, insert on public.client_log to authenticated;
grant select, insert, delete on public.plot_note to authenticated;
grant update (note, shared, fact) on public.plot_note to authenticated;

-- agencies and their people: the owner decides; an agency sees itself
drop policy if exists agency_owner on public.agency; create policy agency_owner on public.agency for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
drop policy if exists agency_self on public.agency; create policy agency_self on public.agency for select to authenticated using (id = (select private.my_agency()));
drop policy if exists person_owner on public.agency_person; create policy person_owner on public.agency_person for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
drop policy if exists person_self on public.agency_person; create policy person_self on public.agency_person for select to authenticated using (agency_id = (select private.my_agency()));
-- buildings and homes: the team edits, the agency reads what it was given
drop policy if exists building_team on public.building; create policy building_team on public.building for all to authenticated using ((select private.is_team())) with check ((select private.is_team()));
drop policy if exists building_given on public.building; create policy building_given on public.building for select to authenticated using (agency_id = (select private.my_agency()));
drop policy if exists home_team on public.building_home; create policy home_team on public.building_home for all to authenticated using ((select private.is_team())) with check ((select private.is_team()));
drop policy if exists home_given on public.building_home; create policy home_given on public.building_home for select to authenticated using (private.my_building(building_id));
-- clients: only the agency's own people. There is no team policy here on purpose.
drop policy if exists client_own on public.agency_client; create policy client_own on public.agency_client for all to authenticated using (agency_id = (select private.my_agency())) with check (agency_id = (select private.my_agency()));
drop policy if exists log_own on public.client_log; create policy log_own on public.client_log for select to authenticated using (private.my_client(client_id));
drop policy if exists log_add on public.client_log; create policy log_add on public.client_log for insert to authenticated with check (private.my_client(client_id) and kind <> 'step');
-- plot notes: the agency's own; the team only what was shared
drop policy if exists plot_own on public.plot_note; create policy plot_own on public.plot_note for all to authenticated using (agency_id = (select private.my_agency())) with check (agency_id = (select private.my_agency()));
drop policy if exists plot_shared on public.plot_note; create policy plot_shared on public.plot_note for select to authenticated using (shared and (select private.is_team()));

create or replace function public.office_me() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t boolean := private.is_team(); g uuid := private.my_agency();
begin
  if not t and g is null then raise exception 'not approved' using errcode = '42501'; end if;
  return jsonb_build_object('email', lower(auth.jwt() ->> 'email'), 'team', t, 'owner', private.is_owner(), 'agency', (select to_jsonb(a) from public.agency a where a.id = g));
end $$;
-- homes with their state: who holds a home is never said
create or replace function public.office_homes(p_building uuid) returns table (id uuid, label text, floor text, rooms text, size_m2 numeric, price_eur numeric, state text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_team() and not private.my_building(p_building) then raise exception 'not approved' using errcode = '42501'; end if;
  return query select h.id, h.label, h.floor, h.rooms, h.size_m2, h.price_eur, coalesce((select case when c.step = 4 then 'held' when c.step = 5 then 'reserved' when c.step >= 6 then 'sold' end
    from public.agency_client c where c.home_id = h.id and c.step >= 4 and not c.closed limit 1), 'free') from public.building_home h where h.building_id = p_building order by h.label;
end $$;
-- what the team sees of any agency's sales: numbers, no people
create or replace function public.office_progress() returns table (building text, agency text, step int, clients bigint) language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_team() then raise exception 'not approved' using errcode = '42501'; end if;
  return query select b.name, a.name, c.step, count(*) from public.agency_client c join public.agency a on a.id = c.agency_id left join public.building b on b.id = c.building_id where not c.closed group by 1, 2, 3 order by 1, 2, 3;
end $$;

/* ---------- briefings and guides ---------- */
create table if not exists private.guide (
  slug text not null check (slug ~ '^[a-z0-9-]{3,60}$'), version int not null check (version > 0), kind text not null check (kind in ('briefing', 'guide')),
  body jsonb not null check (jsonb_typeof(body -> 'sections') = 'array' and body ? 'title' and pg_column_size(body) < 300000), published_by text not null, published_at timestamptz not null default now(), primary key (slug, version));
create table if not exists private.guide_reader (slug text not null, email text not null check (email = lower(email)), due_on date, added_at timestamptz not null default now(), primary key (slug, email));
create table if not exists private.guide_reply (
  slug text not null, version int not null, email text not null, kind text not null check (kind in ('tick', 'comment', 'answer', 'quiz', 'done')), key text not null check (length(key) <= 60),
  value jsonb not null check (pg_column_size(value) < 12000), at timestamptz not null default now(), primary key (slug, version, email, kind, key), foreign key (slug, version) references private.guide on delete cascade);
alter table private.guide enable row level security; alter table private.guide_reader enable row level security; alter table private.guide_reply enable row level security;
revoke all on private.guide, private.guide_reader, private.guide_reply from public, anon, authenticated;

create or replace function private.may_read(p_slug text) returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_owner() or exists (select 1 from private.guide_reader r where r.slug = p_slug and r.email = lower(auth.jwt() ->> 'email') and (private.is_team() or private.my_agency() is not null)) $$;
create or replace function public.learn_list() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me text := lower(auth.jwt() ->> 'email');
begin
  if not private.is_team() and private.my_agency() is null then raise exception 'not approved' using errcode = '42501'; end if;
  return jsonb_build_object('me', me, 'owner', private.is_owner(), 'guides', coalesce((select jsonb_agg(x order by x ->> 'at' desc) from (
    select jsonb_build_object('slug', g.slug, 'version', g.version, 'kind', g.kind, 'title', g.body -> 'title', 'at', g.published_at, 'sections', jsonb_array_length(g.body -> 'sections'),
      'due', (select r.due_on from private.guide_reader r where r.slug = g.slug and r.email = me),
      'ticks', (select count(*) from private.guide_reply r where r.slug = g.slug and r.version = g.version and r.email = me and r.kind = 'tick' and r.value = 'true'),
      'done', (select r.at from private.guide_reply r where r.slug = g.slug and r.version = g.version and r.email = me and r.kind = 'done'),
      'readers', case when private.is_owner() then (select jsonb_agg(jsonb_build_object('email', r.email, 'done', (select d.at from private.guide_reply d where d.slug = g.slug and d.version = g.version and d.email = r.email and d.kind = 'done'))) from private.guide_reader r where r.slug = g.slug) end) x
    from private.guide g where g.version = (select max(m.version) from private.guide m where m.slug = g.slug) and private.may_read(g.slug)) q), '[]'));
end $$;
create or replace function public.learn_get(p_slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g private.guide; me text := lower(auth.jwt() ->> 'email');
begin
  if not coalesce(private.may_read(p_slug), false) then raise exception 'not approved' using errcode = '42501'; end if;
  select * into g from private.guide where slug = p_slug order by version desc limit 1;
  return jsonb_build_object('slug', g.slug, 'version', g.version, 'kind', g.kind, 'at', g.published_at, 'owner', private.is_owner(),
    'body', (g.body - 'quiz') || jsonb_build_object('quiz', coalesce((select jsonb_agg(q.value - 'right' - 'why' order by q.ordinality) from jsonb_array_elements(g.body -> 'quiz') with ordinality q), '[]')),
    'mine', coalesce((select jsonb_object_agg(r.kind || ':' || r.key, r.value) from private.guide_reply r where r.slug = g.slug and r.version = g.version and r.email = me), '{}'),
    'replies', case when private.is_owner() then coalesce((select jsonb_agg(jsonb_build_object('email', r.email, 'version', r.version, 'kind', r.kind, 'key', r.key, 'value', r.value, 'at', r.at) order by r.at) from private.guide_reply r where r.slug = g.slug and r.email <> me), '[]') end);
end $$;
create or replace function public.learn_save(p_slug text, p_version int, p_kind text, p_key text, p_value jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me text := lower(auth.jwt() ->> 'email'); o text; n int;
begin
  if not coalesce(private.may_read(p_slug), false) then raise exception 'not approved' using errcode = '42501'; end if;
  if p_kind not in ('tick', 'comment', 'answer', 'done') then raise exception 'not allowed'; end if;
  if (select count(*) from private.guide_reply where slug = p_slug and version = p_version and email = me) > 300 then raise exception 'too many answers'; end if;
  insert into private.guide_reply (slug, version, email, kind, key, value) values (p_slug, p_version, me, p_kind, p_key, p_value)
    on conflict (slug, version, email, kind, key) do update set value = excluded.value, at = now();
  if p_kind = 'done' then -- one message when they finish, never one per answer
    select count(*) into n from private.guide_reply where slug = p_slug and version = p_version and email = me and kind in ('comment', 'answer') and value not in ('""', 'null');
    for o in select lower(u.email) from public.app_user u where u.role = 'owner' loop
      perform private.notify_add('learn:' || p_slug || ':' || p_version || ':' || me || ':' || o, 'team', '✅ Briefing read by ' || split_part(me, '@', 1), n || ' answers and comments', '✅ Pregled pročitan: ' || split_part(me, '@', 1), 'Odgovora i komentara: ' || n, '/learn.html?g=' || p_slug, me, o);
    end loop;
  end if;
end $$;
create or replace function public.learn_check(p_slug text, p_version int, p_answers jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me text := lower(auth.jwt() ->> 'email'); q jsonb; r jsonb;
begin
  if not coalesce(private.may_read(p_slug), false) then raise exception 'not approved' using errcode = '42501'; end if;
  select body -> 'quiz' into q from private.guide where slug = p_slug and version = p_version;
  select jsonb_build_object('right', count(*) filter (where (x.value ->> 'right') = (p_answers ->> (x.value ->> 'id'))), 'of', count(*),
    'each', jsonb_object_agg(x.value ->> 'id', jsonb_build_object('ok', coalesce((x.value ->> 'right') = (p_answers ->> (x.value ->> 'id')), false), 'right', x.value -> 'right', 'why', x.value -> 'why'))) into r from jsonb_array_elements(q) x;
  if (select count(*) from jsonb_object_keys(p_answers)) < (r ->> 'of')::int then raise exception 'answer every question first'; end if;
  insert into private.guide_reply (slug, version, email, kind, key, value) values (p_slug, p_version, me, 'quiz', 'score', jsonb_build_object('first', r -> 'right', 'best', r -> 'right', 'of', r -> 'of', 'tries', 1))
    on conflict (slug, version, email, kind, key) do update set at = now(), value = guide_reply.value || jsonb_build_object('best', greatest((guide_reply.value ->> 'best')::int, (r ->> 'right')::int), 'tries', (guide_reply.value ->> 'tries')::int + 1);
  return r;
end $$;
-- a new edition: the owner only. Earlier editions and their answers stay.
create or replace function public.learn_publish(p_slug text, p_kind text, p_body jsonb, p_readers text[], p_due date) returns int language plpgsql security definer set search_path = '' as $$
declare me text := lower(auth.jwt() ->> 'email'); v int; r text;
begin
  if not coalesce(private.is_owner(), false) then raise exception 'owner only' using errcode = '42501'; end if;
  foreach r in array p_readers loop
    if not exists (select 1 from public.app_user u where lower(u.email) = lower(r)) and not exists (select 1 from public.agency_person p where p.email = lower(r)) then raise exception 'reader is not approved: %', r; end if;
  end loop;
  select coalesce(max(version), 0) + 1 into v from private.guide where slug = p_slug;
  insert into private.guide (slug, version, kind, body, published_by) values (p_slug, v, p_kind, p_body, me);
  foreach r in array p_readers loop
    insert into private.guide_reader (slug, email, due_on) values (p_slug, lower(r), p_due) on conflict (slug, email) do update set due_on = excluded.due_on;
    perform private.notify_add('guide:' || p_slug || ':' || v || ':' || lower(r), 'team', '📘 ' || (p_body #>> '{title,en}'), 'A new briefing is ready to read', '📘 ' || coalesce(p_body #>> '{title,hr}', p_body #>> '{title,en}'), 'Novi pregled je spreman za čitanje', '/learn.html?g=' || p_slug, me, lower(r));
  end loop;
  return v;
end $$;
revoke execute on function private.may_read(text) from public, anon, authenticated;
revoke execute on function public.office_me(), public.office_homes(uuid), public.office_progress(), public.learn_list(), public.learn_get(text), public.learn_save(text, int, text, text, jsonb), public.learn_check(text, int, jsonb), public.learn_publish(text, text, jsonb, text[], date) from public, anon;
grant execute on function public.office_me(), public.office_homes(uuid), public.office_progress(), public.learn_list(), public.learn_get(text), public.learn_save(text, int, text, text, jsonb), public.learn_check(text, int, jsonb), public.learn_publish(text, text, jsonb, text[], date) to authenticated;

-- an agency's people may create their account too
create or replace function public.hook_approved_signup(event jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.app_user u where lower(u.email) = lower(event -> 'user' ->> 'email')) or exists (select 1 from public.agency_person p where p.email = lower(event -> 'user' ->> 'email')) then return '{}'::jsonb; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'address not approved'));
end $$;
