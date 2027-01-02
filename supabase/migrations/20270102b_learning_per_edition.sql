-- Djedovina · a briefing is opened edition by edition (2 Jan 2027).
-- Before this, somebody who could read one edition saw every later one at once, also one the owner had not read yet.
alter table private.guide_reader add column if not exists version int;
update private.guide_reader r set version = (select max(g.version) from private.guide g where g.slug = r.slug) where r.version is null;
alter table private.guide_reader alter column version set not null;
alter table private.guide_reader drop constraint if exists guide_reader_pkey;
alter table private.guide_reader add constraint guide_reader_pkey primary key (slug, version, email);

-- the edition this person sees: the owner the newest, a reader the newest one opened to them
create or replace function private.my_edition(p_slug text) returns int language sql stable security definer set search_path = '' as $$
  select case when private.is_owner() then (select max(g.version) from private.guide g where g.slug = p_slug)
    when private.is_team() or private.my_agency() is not null then (select max(r.version) from private.guide_reader r where r.slug = p_slug and r.email = lower(auth.jwt() ->> 'email')) end $$;
create or replace function private.may_read(p_slug text, p_version int) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.guide g where g.slug = p_slug and g.version = p_version) and (private.is_owner() or ((private.is_team() or private.my_agency() is not null)
    and exists (select 1 from private.guide_reader r where r.slug = p_slug and r.version = p_version and r.email = lower(auth.jwt() ->> 'email')))) $$;
revoke execute on function private.my_edition(text), private.may_read(text, int) from public, anon, authenticated;

-- open an edition that is already there: the owner only
create or replace function public.learn_open(p_slug text, p_version int, p_readers text[], p_due date) returns void language plpgsql security definer set search_path = '' as $$
declare me text := lower(auth.jwt() ->> 'email'); r text; b jsonb;
begin
  if not coalesce(private.is_owner(), false) then raise exception 'owner only' using errcode = '42501'; end if;
  select body into b from private.guide where slug = p_slug and version = p_version; if b is null then raise exception 'no such edition'; end if;
  foreach r in array p_readers loop
    if not exists (select 1 from public.app_user u where lower(u.email) = lower(r)) and not exists (select 1 from public.agency_person p where p.email = lower(r)) then raise exception 'reader is not approved: %', r; end if;
    insert into private.guide_reader (slug, version, email, due_on) values (p_slug, p_version, lower(r), p_due) on conflict (slug, version, email) do update set due_on = excluded.due_on;
    perform private.notify_add('guide:' || p_slug || ':' || p_version || ':' || lower(r), 'team', '📘 ' || (b #>> '{title,en}'), 'A new briefing is ready to read', '📘 ' || coalesce(b #>> '{title,hr}', b #>> '{title,en}'), 'Novi pregled je spreman za čitanje', '/learn.html?g=' || p_slug, me, lower(r));
  end loop;
end $$;
revoke execute on function public.learn_open(text, int, text[], date) from public, anon;
grant execute on function public.learn_open(text, int, text[], date) to authenticated;

create or replace function public.learn_publish(p_slug text, p_kind text, p_body jsonb, p_readers text[], p_due date) returns int language plpgsql security definer set search_path = '' as $$
declare me text := lower(auth.jwt() ->> 'email'); v int;
begin
  if not coalesce(private.is_owner(), false) then raise exception 'owner only' using errcode = '42501'; end if;
  select coalesce(max(version), 0) + 1 into v from private.guide where slug = p_slug;
  insert into private.guide (slug, version, kind, body, published_by) values (p_slug, v, p_kind, p_body, me);
  if cardinality(p_readers) > 0 then perform public.learn_open(p_slug, v, p_readers, p_due); end if;
  return v;
end $$;
create or replace function public.learn_list() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me text := lower(auth.jwt() ->> 'email');
begin
  if not private.is_team() and private.my_agency() is null then raise exception 'not approved' using errcode = '42501'; end if;
  return jsonb_build_object('me', me, 'owner', private.is_owner(), 'guides', coalesce((select jsonb_agg(x order by x ->> 'at' desc) from (
    select jsonb_build_object('slug', g.slug, 'version', g.version, 'kind', g.kind, 'title', g.body -> 'title', 'at', g.published_at, 'sections', jsonb_array_length(g.body -> 'sections'),
      'due', (select r.due_on from private.guide_reader r where r.slug = g.slug and r.version = g.version and r.email = me),
      'ticks', (select count(*) from private.guide_reply r where r.slug = g.slug and r.version = g.version and r.email = me and r.kind = 'tick' and r.value = 'true'),
      'done', (select r.at from private.guide_reply r where r.slug = g.slug and r.version = g.version and r.email = me and r.kind = 'done'),
      'readers', case when private.is_owner() then (select jsonb_agg(jsonb_build_object('email', r.email, 'done', (select d.at from private.guide_reply d where d.slug = g.slug and d.version = g.version and d.email = r.email and d.kind = 'done'))) from private.guide_reader r where r.slug = g.slug and r.version = g.version) end) x
    from private.guide g where g.version = private.my_edition(g.slug)) q), '[]'));
end $$;
create or replace function public.learn_get(p_slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g private.guide; me text := lower(auth.jwt() ->> 'email');
begin
  if private.my_edition(p_slug) is null then raise exception 'not approved' using errcode = '42501'; end if;
  select * into g from private.guide where slug = p_slug and version = private.my_edition(p_slug);
  return jsonb_build_object('slug', g.slug, 'version', g.version, 'kind', g.kind, 'at', g.published_at, 'owner', private.is_owner(), 'readers', case when private.is_owner() then coalesce((select jsonb_agg(r.email) from private.guide_reader r where r.slug = g.slug and r.version = g.version), '[]') end, 'people', case when private.is_owner() then (select jsonb_agg(distinct lower(u.email)) from public.app_user u where u.role <> 'owner') end,
    'body', (g.body - 'quiz') || jsonb_build_object('quiz', coalesce((select jsonb_agg(q.value - 'right' - 'why' order by q.ordinality) from jsonb_array_elements(g.body -> 'quiz') with ordinality q), '[]')),
    'mine', coalesce((select jsonb_object_agg(r.kind || ':' || r.key, r.value) from private.guide_reply r where r.slug = g.slug and r.version = g.version and r.email = me), '{}'),
    'replies', case when private.is_owner() then coalesce((select jsonb_agg(jsonb_build_object('email', r.email, 'version', r.version, 'kind', r.kind, 'key', r.key, 'value', r.value, 'at', r.at) order by r.at) from private.guide_reply r where r.slug = g.slug and r.email <> me), '[]') end);
end $$;
create or replace function public.learn_save(p_slug text, p_version int, p_kind text, p_key text, p_value jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me text := lower(auth.jwt() ->> 'email'); o text; n int;
begin
  if not coalesce(private.may_read(p_slug, p_version), false) then raise exception 'not approved' using errcode = '42501'; end if;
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
  if not coalesce(private.may_read(p_slug, p_version), false) then raise exception 'not approved' using errcode = '42501'; end if;
  select body -> 'quiz' into q from private.guide where slug = p_slug and version = p_version;
  select jsonb_build_object('right', count(*) filter (where (x.value ->> 'right') = (p_answers ->> (x.value ->> 'id'))), 'of', count(*),
    'each', jsonb_object_agg(x.value ->> 'id', jsonb_build_object('ok', coalesce((x.value ->> 'right') = (p_answers ->> (x.value ->> 'id')), false), 'right', x.value -> 'right', 'why', x.value -> 'why'))) into r from jsonb_array_elements(q) x;
  if (select count(*) from jsonb_object_keys(p_answers)) < (r ->> 'of')::int then raise exception 'answer every question first'; end if;
  insert into private.guide_reply (slug, version, email, kind, key, value) values (p_slug, p_version, me, 'quiz', 'score', jsonb_build_object('first', r -> 'right', 'best', r -> 'right', 'of', r -> 'of', 'tries', 1))
    on conflict (slug, version, email, kind, key) do update set at = now(), value = guide_reply.value || jsonb_build_object('best', greatest((guide_reply.value ->> 'best')::int, (r ->> 'right')::int), 'tries', (guide_reply.value ->> 'tries')::int + 1);
  return r;
end $$;
drop function if exists private.may_read(text);
