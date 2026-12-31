-- Djedovina · notifications on the phone and computer, and site drafts shared by the team
-- (31 Dec 2026, asked for by David). What an event IS lives in 20261231b_notify_collect.sql.
-- Nobody but the server reads the queue, the devices or the keys. The app uses the functions below.

create table if not exists public.site_draft (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(name) between 1 and 120),
  body jsonb not null check (jsonb_typeof(body -> 'parcels') = 'array' and pg_column_size(body) < 400000),
  saved_by text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.site_draft enable row level security;
revoke all on public.site_draft from public, anon, authenticated;
grant select, insert, delete on public.site_draft to authenticated;
grant update (name, body) on public.site_draft to authenticated;
grant all on public.site_draft to service_role;
drop policy if exists team_drafts on public.site_draft;
create policy team_drafts on public.site_draft for all to authenticated
  using ((select private.is_team())) with check ((select private.is_team()));
-- who and when come from the sign-in, never from the browser
create or replace function private.draft_stamp() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.saved_by := coalesce(lower(auth.jwt() ->> 'email'), new.saved_by); new.updated_at := now(); return new;
end $$;
revoke execute on function private.draft_stamp() from public, anon, authenticated;
drop trigger if exists site_draft_stamp on public.site_draft;
create trigger site_draft_stamp before insert or update on public.site_draft for each row execute function private.draft_stamp();

create table if not exists private.push_device (
  id bigint generated always as identity primary key,
  email text not null, endpoint text not null unique, p256dh text not null, auth text not null,
  device text not null default '', created_at timestamptz not null default now(), last_ok timestamptz, fails int not null default 0
);
create index if not exists push_device_email_idx on private.push_device (email);
create table if not exists private.notify_pref (
  email text primary key, off text[] not null default '{}',
  quiet_from time, quiet_to time, digest_at time, lang text not null default 'en' check (lang in ('en', 'hr'))
);
create table if not exists private.notify_event (
  id bigint generated always as identity primary key,
  ref text not null unique, -- the same happening is queued once, however often the collector looks
  kind text not null check (kind in ('court', 'deadline', 'owner', 'step', 'team', 'draft', 'digest', 'test')),
  title text not null, body text not null default '', title_hr text, body_hr text,
  url text not null default '/', actor text, only_for text, created_at timestamptz not null default now()
);
create table if not exists private.notify_delivery (
  event_id bigint not null references private.notify_event(id) on delete cascade,
  email text not null, due_at timestamptz not null default now(), claimed_at timestamptz, sent_at timestamptz,
  status text not null default 'waiting' check (status in ('waiting', 'sent', 'failed', 'dropped')), tries int not null default 0,
  primary key (event_id, email)
);
create index if not exists notify_delivery_due_idx on private.notify_delivery (due_at) where status = 'waiting';
create table if not exists private.notify_state (key text primary key, value text);
revoke all on private.push_device, private.notify_pref, private.notify_event, private.notify_delivery, private.notify_state from public, anon, authenticated;
alter table private.push_device enable row level security;
alter table private.notify_pref enable row level security;
alter table private.notify_event enable row level security;
alter table private.notify_delivery enable row level security;
alter table private.notify_state enable row level security;

-- what one person sees and changes: always the signed-in address, never one sent by the browser
create or replace function public.notify_get() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare e text := lower(auth.jwt() ->> 'email'); p private.notify_pref;
begin
  if not private.is_team() then raise exception 'not approved' using errcode = '42501'; end if;
  select * into p from private.notify_pref where email = e;
  return jsonb_build_object('key', (select value from private.notify_state where key = 'vapid_public'),
    'off', coalesce(to_jsonb(p.off), '[]'), 'quiet_from', to_char(p.quiet_from, 'HH24:MI'), 'quiet_to', to_char(p.quiet_to, 'HH24:MI'), 'digest_at', to_char(p.digest_at, 'HH24:MI'),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'device', d.device, 'since', d.created_at, 'last_ok', d.last_ok, 'tail', right(d.endpoint, 24)) order by d.created_at) from private.push_device d where d.email = e), '[]'));
end $$;
create or replace function public.notify_save(p_off text[], p_quiet_from time, p_quiet_to time, p_digest_at time, p_lang text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_team() then raise exception 'not approved' using errcode = '42501'; end if;
  insert into private.notify_pref (email, off, quiet_from, quiet_to, digest_at, lang)
  values (lower(auth.jwt() ->> 'email'), coalesce(p_off, '{}'), p_quiet_from, p_quiet_to, p_digest_at, case when p_lang = 'hr' then 'hr' else 'en' end)
  on conflict (email) do update set off = excluded.off, quiet_from = excluded.quiet_from, quiet_to = excluded.quiet_to, digest_at = excluded.digest_at, lang = excluded.lang;
end $$;
create or replace function public.push_on(p_endpoint text, p_p256dh text, p_auth text, p_device text) returns void
language plpgsql security definer set search_path = '' as $$
declare e text := lower(auth.jwt() ->> 'email');
begin
  if not private.is_team() then raise exception 'not approved' using errcode = '42501'; end if;
  if p_endpoint !~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)/' or length(p_endpoint) > 1000
     or length(p_p256dh) not between 80 and 100 or length(p_auth) not between 16 and 40 then raise exception 'not a push address'; end if;
  if (select count(*) from private.push_device where email = e and endpoint <> p_endpoint) >= 10 then raise exception 'too many devices'; end if;
  insert into private.push_device (email, endpoint, p256dh, auth, device) values (e, p_endpoint, p_p256dh, p_auth, left(coalesce(p_device, ''), 80))
  on conflict (endpoint) do update set email = excluded.email, p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device, fails = 0;
end $$;
create or replace function public.push_off(p_endpoint text, p_id bigint default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_team() then raise exception 'not approved' using errcode = '42501'; end if;
  delete from private.push_device where email = lower(auth.jwt() ->> 'email') and (endpoint = p_endpoint or id = p_id);
end $$;
revoke execute on function public.notify_get(), public.notify_save(text[], time, time, time, text), public.push_on(text, text, text, text), public.push_off(text, bigint) from public, anon;
grant execute on function public.notify_get(), public.notify_save(text[], time, time, time, text), public.push_on(text, text, text, text), public.push_off(text, bigint) to authenticated;

-- when may this person be disturbed: now, or when their quiet hours end (Croatian time)
create or replace function private.after_quiet(p_from time, p_to time, p_now timestamptz default now()) returns timestamptz
language sql stable set search_path = '' as $$
  select case
    when p_from is null or p_to is null or p_from = p_to then p_now
    when (p_from < p_to and l::time >= p_from and l::time < p_to) or (p_from > p_to and l::time < p_to) then (l::date + p_to) at time zone 'Europe/Zagreb'
    when p_from > p_to and l::time >= p_from then (l::date + 1 + p_to) at time zone 'Europe/Zagreb'
    else p_now end
  from (select p_now at time zone 'Europe/Zagreb' as l) x
$$;

-- one event, handed to each approved person who has a device and has not switched this kind off
create or replace function private.notify_add(p_ref text, p_kind text, p_title text, p_body text, p_title_hr text, p_body_hr text, p_url text, p_actor text default null, p_only text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  insert into private.notify_event (ref, kind, title, body, title_hr, body_hr, url, actor, only_for)
  values (p_ref, p_kind, left(p_title, 120), left(coalesce(p_body, ''), 300), left(p_title_hr, 120), left(p_body_hr, 300), coalesce(p_url, '/'), lower(p_actor), lower(p_only))
  on conflict (ref) do nothing returning id into v_id;
  if v_id is null then return; end if;
  insert into private.notify_delivery (event_id, email, due_at)
  select v_id, lower(u.email), case when p_kind = 'test' then now() else private.after_quiet(p.quiet_from, p.quiet_to) end
  from public.app_user u left join private.notify_pref p on p.email = lower(u.email)
  where exists (select 1 from private.push_device d where d.email = lower(u.email))
    and (p_only is null or lower(u.email) = lower(p_only)) and lower(u.email) is distinct from lower(p_actor)
    and (p_kind = 'test' or not (p_kind = any (coalesce(p.off, '{}'))));
end $$;

-- the sender takes what is due. More than three of one kind for one person become one line.
create or replace function public.notify_claim() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  update private.notify_delivery d set status = 'dropped' where d.status = 'waiting'
    and (d.tries >= 5 or not exists (select 1 from public.app_user u where lower(u.email) = d.email) or not exists (select 1 from private.push_device x where x.email = d.email));
  with due as (
    select d.event_id, d.email from private.notify_delivery d
    where d.status = 'waiting' and d.due_at <= now() and (d.claimed_at is null or d.claimed_at < now() - interval '10 minutes')
    order by d.due_at limit 200 for update skip locked
  ), took as (
    update private.notify_delivery d set claimed_at = now(), tries = d.tries + 1 from due where d.event_id = due.event_id and d.email = due.email returning d.event_id, d.email
  ), rows as (
    select t.email, e.kind, e.id, e.url, e.created_at, coalesce(p.lang, 'en') lang,
      case when p.lang = 'hr' then coalesce(e.title_hr, e.title) else e.title end title, case when p.lang = 'hr' then coalesce(e.body_hr, e.body) else e.body end body,
      count(*) over (partition by t.email, e.kind) n
    from took t join private.notify_event e on e.id = t.event_id left join private.notify_pref p on p.email = t.email
  ), notes as (
    select email, lang, kind, array[id] ids, title, body, url, 'e' || id tag, created_at from rows where n <= 3
    union all
    select email, lang, kind, array_agg(id), left(min(title) || case when lang = 'hr' then ' i još ' else ' and ' end || (count(*) - 1) || case when lang = 'hr' then '' else ' more' end, 120),
      left(string_agg(nullif(body, ''), ' · ' order by id), 300), '/#/today', kind || max(id), max(created_at) from rows where n > 3 group by email, lang, kind
  )
  select jsonb_agg(jsonb_build_object('email', n.email, 'ids', n.ids, 'kind', n.kind, 'title', n.title, 'body', n.body, 'url', n.url, 'tag', n.tag, 'lang', n.lang,
    'devices', (select jsonb_agg(jsonb_build_object('id', x.id, 'endpoint', x.endpoint, 'p256dh', x.p256dh, 'auth', x.auth)) from private.push_device x where x.email = n.email)) order by n.created_at)
  into v from notes n;
  return coalesce(v, '[]');
end $$;
-- p_done: [{email, ids, ok}], p_gone: device ids the push service says no longer exist
create or replace function public.notify_done(p_done jsonb, p_gone bigint[], p_ok bigint[], p_bad bigint[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  update private.notify_delivery d set status = case when (r ->> 'ok')::boolean then 'sent' when d.tries >= 5 then 'failed' else 'waiting' end,
      sent_at = case when (r ->> 'ok')::boolean then now() end, due_at = case when (r ->> 'ok')::boolean then d.due_at else now() + d.tries * interval '10 minutes' end, claimed_at = null
    from jsonb_array_elements(p_done) r where d.email = r ->> 'email' and d.event_id in (select jsonb_array_elements_text(r -> 'ids')::bigint);
  update private.push_device set last_ok = now(), fails = 0 where id = any (p_ok);
  update private.push_device set fails = fails + 1 where id = any (p_bad);
  delete from private.push_device where id = any (p_gone) or fails >= 20;
end $$;
create or replace function public.notify_test(p_email text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from private.notify_event where kind = 'test' and only_for = lower(p_email) and created_at > now() - interval '1 hour') >= 10 then raise exception 'too many tests'; end if;
  perform private.notify_add('test:' || gen_random_uuid(), 'test', '🔔 Notifications work', 'This is how Djedovina will tell you.', '🔔 Obavijesti rade', 'Ovako će vam se Djedovina javljati.', '/#/today', null, p_email);
end $$;

-- the sender's own keys: made by the sender, kept in the vault, shown to nobody
create or replace function public.notify_keys(p_public text default null, p_private text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_private is not null and not exists (select 1 from vault.secrets where name = 'notify_vapid_private') then
    perform vault.create_secret(p_private, 'notify_vapid_private', 'Notifications: identity of the sender');
    insert into private.notify_state values ('vapid_public', p_public) on conflict (key) do update set value = excluded.value;
  end if;
  return jsonb_build_object('public', (select value from private.notify_state where key = 'vapid_public'), 'private', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_vapid_private'));
end $$;
-- is this call from our own timetable? False when no secret is stored.
create or replace function public.notify_is_cron(p_secret text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_secret) >= 32 and (select sha256(convert_to(decrypted_secret, 'utf8')) from vault.decrypted_secrets where name = 'notify_cron') = sha256(convert_to(p_secret, 'utf8')), false)
$$;
revoke execute on function private.after_quiet(time, time, timestamptz), private.notify_add(text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.notify_claim(), public.notify_done(jsonb, bigint[], bigint[], bigint[]), public.notify_test(text), public.notify_keys(text, text), public.notify_is_cron(text) from public, anon, authenticated;
grant execute on function public.notify_claim(), public.notify_done(jsonb, bigint[], bigint[], bigint[]), public.notify_test(text), public.notify_keys(text, text), public.notify_is_cron(text) to service_role;
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'notify_cron') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'notify_cron', 'Notifications: proof that the timetable is calling');
  end if;
end $$;
