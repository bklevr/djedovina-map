-- Djedovina · the phone says that it received a message, and a test leaves time to lock the phone (31 Dec 2026)
alter table private.notify_delivery add column if not exists receipt uuid not null default gen_random_uuid(), add column if not exists received_at timestamptz;
create unique index if not exists notify_delivery_receipt_idx on private.notify_delivery (receipt);
-- the receipt number only ever travelled inside the encrypted message, so whoever knows it is the phone
create or replace function public.notify_seen(p_receipt uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update private.notify_delivery set received_at = coalesce(received_at, now()) where receipt = p_receipt and status <> 'dropped'; return found;
end $$;
revoke execute on function public.notify_seen(uuid) from public, anon, authenticated;
grant execute on function public.notify_seen(uuid) to service_role;
create or replace function public.notify_claim() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  insert into private.notify_state values ('sender_at', now()::text) on conflict (key) do update set value = excluded.value; -- read by the watchdog
  update private.notify_delivery d set status = 'dropped' where d.status = 'waiting'
    and (d.tries >= 5 or not exists (select 1 from public.app_user u where lower(u.email) = d.email) or not exists (select 1 from private.push_device x where x.email = d.email));
  with due as (
    select d.event_id, d.email from private.notify_delivery d
    where d.status = 'waiting' and d.due_at <= now() and (d.claimed_at is null or d.claimed_at < now() - interval '10 minutes')
    order by d.due_at limit 200 for update skip locked
  ), took as (
    update private.notify_delivery d set claimed_at = now(), tries = d.tries + 1 from due where d.event_id = due.event_id and d.email = due.email returning d.event_id, d.email, d.receipt
  ), rows as (
    select t.email, t.receipt, e.kind, e.id, e.url, e.created_at, coalesce(p.lang, 'en') lang,
      case when p.lang = 'hr' then coalesce(e.title_hr, e.title) else e.title end title, case when p.lang = 'hr' then coalesce(e.body_hr, e.body) else e.body end body,
      count(*) over (partition by t.email, e.kind) n
    from took t join private.notify_event e on e.id = t.event_id left join private.notify_pref p on p.email = t.email
  ), notes as (
    select email, lang, kind, receipt, array[id] ids, title, body, url, 'e' || id tag, created_at from rows where n <= 3
    union all
    select email, lang, kind, (array_agg(receipt))[1], array_agg(id), left(min(title) || case when lang = 'hr' then ' i još ' else ' and ' end || (count(*) - 1) || case when lang = 'hr' then '' else ' more' end, 120),
      left(string_agg(nullif(body, ''), ' · ' order by id), 300), '/#/today', kind || max(id), max(created_at) from rows where n > 3 group by email, lang, kind
  )
  select jsonb_agg(jsonb_build_object('email', n.email, 'ids', n.ids, 'kind', n.kind, 'title', n.title, 'body', n.body, 'url', n.url, 'tag', n.tag, 'receipt', n.receipt, 'lang', n.lang,
    'devices', (select jsonb_agg(jsonb_build_object('id', x.id, 'endpoint', x.endpoint, 'p256dh', x.p256dh, 'auth', x.auth)) from private.push_device x where x.email = n.email)) order by n.created_at)
  into v from notes n;
  return coalesce(v, '[]');
end $$;
create or replace function public.notify_get() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare e text := lower(auth.jwt() ->> 'email'); p private.notify_pref;
begin
  if not private.is_team() then raise exception 'not approved' using errcode = '42501'; end if;
  select * into p from private.notify_pref where email = e;
  return jsonb_build_object('key', (select value from private.notify_state where key = 'vapid_public'),
    'off', coalesce(to_jsonb(p.off), '[]'), 'digest_at', to_char(case when p.email is null then '07:30'::time else p.digest_at end, 'HH24:MI'), -- on at 07:30 until the person says otherwise
    'test', (select jsonb_build_object('at', v.created_at, 'sent', d.sent_at, 'received', d.received_at) from private.notify_event v join private.notify_delivery d on d.event_id = v.id and d.email = e where v.kind = 'test' and v.only_for = e order by v.id desc limit 1),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'device', d.device, 'since', d.created_at, 'last_ok', d.last_ok, 'tail', right(d.endpoint, 24)) order by d.created_at) from private.push_device d where d.email = e), '[]'));
end $$;
create or replace function public.notify_test(p_email text) returns void language plpgsql security definer set search_path = '' as $$
declare v_ref text := 'test:' || gen_random_uuid();
begin
  if (select count(*) from private.notify_event where kind = 'test' and only_for = lower(p_email) and created_at > now() - interval '1 hour') >= 10 then raise exception 'too many tests'; end if;
  perform private.notify_add(v_ref, 'test', '🔔 Notifications work', 'This is how Djedovina will tell you.', '🔔 Obavijesti rade', 'Ovako će vam se Djedovina javljati.', '/#/today', null, p_email);
  -- time to lock the phone first
  update private.notify_delivery d set due_at = now() + interval '7 seconds' from private.notify_event v where v.id = d.event_id and v.ref = v_ref;
end $$;
