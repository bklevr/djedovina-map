-- Djedovina · what is worth a notification, the timetable and the watchdog (31 Dec 2026, asked for by David)
-- Every happening has a fixed reference, so looking again never sends it twice. The first run marks what
-- already exists as seen. All times are Croatian. "Ours" = on a prospect or on something we watch.

-- the data service writes as the server, so the app says who is working; used only to not tell that person
create table if not exists private.work_mark (email text not null, at timestamptz not null default now());
alter table private.work_mark enable row level security;
revoke all on private.work_mark from public, anon, authenticated;
create or replace function public.work_mark() returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_team() then raise exception 'not approved' using errcode = '42501'; end if;
  insert into private.work_mark (email) values (lower(auth.jwt() ->> 'email'));
end $$;
revoke execute on function public.work_mark() from public, anon;
grant execute on function public.work_mark() to authenticated;
create or replace function private.who_did(p_at timestamptz) returns text language sql stable set search_path = '' as $$
  select w.email from private.work_mark w where w.at between p_at - interval '5 seconds' and p_at + interval '60 seconds' order by abs(extract(epoch from w.at - p_at)) limit 1
$$;

create or replace view private.our_notice with (security_invoker = true) as
  select n.id, n.kind, n.case_no, n.court, n.expires_at, n.harvested_at, x.parcel_id, x.place, x.prospect_id
  from public.notice n
  cross join lateral (
    select p.id parcel_id, p.parcel_no || ', ' || k.name place, (select min(pp.prospect_id) from public.prospect_parcel pp where pp.parcel_id = p.id) prospect_id
    from public.parcel p join public.cadastral_municipality k on k.id = p.ko_id
    where (p.id = n.matched_parcel or p.id in (select pl.parcel_id from public.parcel_lr pl where pl.lr_unit_id = n.matched_lr_unit))
      and (exists (select 1 from public.prospect_parcel pp where pp.parcel_id = p.id)
        or exists (select 1 from public.watch w where w.kind = 'parcel' and w.ref_id = p.id)
        or exists (select 1 from public.watch w join public.parcel_lr pl on pl.lr_unit_id = w.ref_id where w.kind = 'folio' and pl.parcel_id = p.id))
    order by p.id limit 1
  ) x
  where n.matched_parcel is not null or n.matched_lr_unit is not null;
create or replace view private.open_step with (security_invoker = true) as
  select 'i' || i.id id, i.next_step what, i.next_step_due due, i.prospect_id from public.crm_interaction i where not i.next_step_done and i.next_step_due is not null and coalesce(i.next_step, '') <> ''
  union all
  select 't' || t.id, t.title, t.due, t.prospect_id from public.task t where not t.done and t.due is not null;
revoke all on private.our_notice, private.open_step from public, anon, authenticated;

create or replace function private.notify_collect(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  l timestamp := p_now at time zone 'Europe/Zagreb'; today date := l::date; r record; bad text := '';
  seed boolean := not exists (select 1 from private.notify_state where key = 'seeded');
  before bigint := coalesce((select max(id) from private.notify_event), 0);
  s_n int; d_n int; w_n int; txt text; txt_hr text;
begin
  -- 1. a court notice on our parcels
  begin
    for r in select * from private.our_notice o where o.expires_at is null or o.expires_at >= today loop
      if seed then insert into private.notify_event (ref, kind, title) values ('court:' || r.id, 'court', 'seen') on conflict (ref) do nothing; continue; end if;
      perform private.notify_add('court:' || r.id, 'court', '⚖️ Court notice on parcel ' || r.place,
        concat_ws(' · ', case r.kind when 'probate' then 'Probate' else 'Title correction' end, r.case_no, r.court, 'on the board until ' || to_char(r.expires_at, 'DD Mon YYYY')),
        '⚖️ Sudska objava za česticu ' || r.place,
        concat_ws(' · ', case r.kind when 'probate' then 'Ostavina' else 'Ispravni postupak' end, r.case_no, r.court, 'objavljeno do ' || to_char(r.expires_at, 'DD.MM.YYYY.')),
        case when r.prospect_id is null then '/#/map' else '/#/prospect/' || r.prospect_id end);
    end loop;
  exception when others then bad := bad || ' court: ' || sqlerrm; end;
  -- 2. its deadline, 7 days and 1 day before, in the morning
  begin
    if seed or l::time >= '08:00' then
      for r in select o.*, o.expires_at - today as days from private.our_notice o where o.expires_at between today and today + 7 loop
        txt := 'deadline:' || r.id || case when r.days <= 1 then ':1' else ':7' end;
        if seed then insert into private.notify_event (ref, kind, title) values (txt, 'deadline', 'seen') on conflict (ref) do nothing; continue; end if;
        perform private.notify_add(txt, 'deadline',
          '⏰ ' || case r.days when 0 then 'Today' when 1 then 'Tomorrow' else r.days || ' days' end || ': court notice on ' || r.place || ' ends',
          concat_ws(' · ', r.case_no, 'the notice period ends on ' || to_char(r.expires_at, 'DD Mon YYYY'), 'the exact legal deadline is in the notice'),
          '⏰ ' || case r.days when 0 then 'Danas' when 1 then 'Sutra' else 'Za ' || r.days || ' dana' end || ' istječe objava: ' || r.place,
          concat_ws(' · ', r.case_no, 'objava traje do ' || to_char(r.expires_at, 'DD.MM.YYYY.'), 'točan rok piše u objavi'),
          case when r.prospect_id is null then '/#/map' else '/#/prospect/' || r.prospect_id end);
      end loop;
    end if;
  exception when others then bad := bad || ' deadline: ' || sqlerrm; end;
  -- 3. an owner change on something we watch
  begin
    for r in select c.id, c.lr_unit_id, u.unit_no, k.name ko, jsonb_array_length(case when jsonb_typeof(c.added) = 'array' then c.added else '[]' end) a,
        jsonb_array_length(case when jsonb_typeof(c.removed) = 'array' then c.removed else '[]' end) m, jsonb_array_length(case when jsonb_typeof(c.changed) = 'array' then c.changed else '[]' end) s
      from public.change_event c join public.lr_unit u on u.id = c.lr_unit_id join public.cadastral_municipality k on k.id = u.ko_id
      where c.detected_at > p_now - interval '2 days' and public.is_watched_unit(c.lr_unit_id) loop
      if seed then insert into private.notify_event (ref, kind, title) values ('owner:' || r.id, 'owner', 'seen') on conflict (ref) do nothing; continue; end if;
      perform private.notify_add('owner:' || r.id, 'owner', '🔁 Owners changed: ' || case when r.unit_no like 'ZK %' then 'folio ' || substr(r.unit_no, 4) else 'sheet ' || r.unit_no end || ', ' || r.ko,
        concat_ws(' · ', case when r.a > 0 then r.a || ' added' end, case when r.m > 0 then r.m || ' removed' end, case when r.s > 0 then r.s || ' with a new share' end),
        '🔁 Promjena vlasnika: ' || case when r.unit_no like 'ZK %' then 'uložak ' || substr(r.unit_no, 4) else 'posjedovni list ' || r.unit_no end || ', ' || r.ko,
        concat_ws(' · ', case when r.a > 0 then 'dodano ' || r.a end, case when r.m > 0 then 'uklonjeno ' || r.m end, case when r.s > 0 then 'promijenjen udio ' || r.s end),
        '/#/folio/' || r.lr_unit_id);
    end loop;
  exception when others then bad := bad || ' owner: ' || sqlerrm; end;
  -- 4. team work: a new prospect, a new stage, a new meeting. A minute's wait, so that "who" has arrived.
  begin
    for r in select a.id, a.op, a.at, a.row_id, coalesce(a.new_row ->> 'name', '') name, a.changed -> 'stage' ->> 'from' f, a.changed -> 'stage' ->> 'to' t
      from public.audit_log a where a.table_name = 'prospect' and (a.op = 'INSERT' or (a.op = 'UPDATE' and a.changed ? 'stage'))
        and a.at between p_now - interval '2 days' and p_now - interval '1 minute' order by a.id loop
      if seed then insert into private.notify_event (ref, kind, title) values ('work:' || r.id, 'team', 'seen') on conflict (ref) do nothing; continue; end if;
      perform private.notify_add('work:' || r.id, 'team',
        case when r.op = 'INSERT' then '📍 New prospect' else '📈 Stage ' || r.f || ' to ' || r.t end, r.name,
        case when r.op = 'INSERT' then '📍 Novi predmet' else '📈 Faza ' || r.f || ' → ' || r.t end, r.name, '/#/prospect/' || r.row_id, private.who_did(r.at));
    end loop;
    for r in select i.id, i.title, i.kind, i.created_by, i.prospect_id from public.crm_interaction i where i.created_at between p_now - interval '2 days' and p_now - interval '1 minute' loop
      if seed then insert into private.notify_event (ref, kind, title) values ('meeting:' || r.id, 'team', 'seen') on conflict (ref) do nothing; continue; end if;
      perform private.notify_add('meeting:' || r.id, 'team', '🤝 New ' || case when r.kind = 'other' then 'contact' else r.kind end, r.title,
        '🤝 ' || case r.kind when 'meeting' then 'Novi sastanak' when 'call' then 'Novi poziv' when 'email' then 'Nova e-pošta' when 'message' then 'Nova poruka' when 'visit' then 'Novi posjet' when 'viewing' then 'Novo razgledavanje' when 'note' then 'Nova bilješka' else 'Novi kontakt' end,
        r.title, case when r.prospect_id is null then '/#/contacts' else '/#/prospect/' || r.prospect_id end, case when r.created_by like '%@%' then r.created_by end);
    end loop;
  exception when others then bad := bad || ' team: ' || sqlerrm; end;
  -- 5. a shared site draft: at most once a day for each draft
  begin
    for r in select s.id, s.name, s.saved_by, (s.updated_at at time zone 'Europe/Zagreb')::date as day from public.site_draft s where s.updated_at between p_now - interval '2 days' and p_now - interval '2 minutes' loop
      if seed then insert into private.notify_event (ref, kind, title) values ('draft:' || r.id || ':' || r.day, 'draft', 'seen') on conflict (ref) do nothing; continue; end if;
      perform private.notify_add('draft:' || r.id || ':' || r.day, 'draft', '📐 Shared site draft: ' || r.name, 'Saved by ' || split_part(r.saved_by, '@', 1),
        '📐 Zajednička skica lokacije: ' || r.name, 'Spremio/la ' || split_part(r.saved_by, '@', 1), '/#/sites', nullif(r.saved_by, ''));
    end loop;
  exception when others then bad := bad || ' draft: ' || sqlerrm; end;
  -- 6. for each person: the morning summary, or, for who switched it off, the next steps of today
  begin
    if not seed then
      select count(*) into s_n from private.open_step o where o.due <= today;
      select count(*) into d_n from private.our_notice o where o.expires_at between today and today + 7;
      select (select count(*) from public.change_event c where c.detected_at > p_now - interval '1 day' and public.is_watched_unit(c.lr_unit_id))
           + (select count(*) from private.our_notice o where o.harvested_at > p_now - interval '1 day') into w_n;
      for r in select distinct v.email, case when p.email is null then '07:30'::time else p.digest_at end digest_at, coalesce(p.lang, 'en') = 'hr' is_hr
        from private.push_device v left join private.notify_pref p on p.email = v.email loop
        if r.digest_at is not null then
          if l >= today + r.digest_at and l < today + r.digest_at + interval '2 hours' and s_n + d_n + w_n > 0 then
            txt := concat_ws(' · ', case when s_n > 0 then 'Next steps: ' || s_n end, case when d_n > 0 then 'Court deadlines this week: ' || d_n end, case when w_n > 0 then 'New since yesterday: ' || w_n end,
              (select string_agg(left(x.what, 80), ' · ') from (select o.what from private.open_step o where o.due <= today order by o.due limit 3) x));
            txt_hr := concat_ws(' · ', case when s_n > 0 then 'Sljedeći koraci: ' || s_n end, case when d_n > 0 then 'Sudski rokovi ovaj tjedan: ' || d_n end, case when w_n > 0 then 'Novo od jučer: ' || w_n end,
              (select string_agg(left(x.what, 80), ' · ') from (select o.what from private.open_step o where o.due <= today order by o.due limit 3) x));
            perform private.notify_add('digest:' || r.email || ':' || today, 'digest', '☀️ Your day in Djedovina', txt, '☀️ Vaš dan u Djedovini', txt_hr, '/#/today', null, r.email);
          end if;
        elsif l::time >= '08:00' then
          perform private.notify_add('step:' || o.id || ':' || today || ':' || r.email, 'step', '📌 Due today', o.what, '📌 Za danas', o.what,
            case when o.prospect_id is null then '/#/today' else '/#/prospect/' || o.prospect_id end, null, r.email) from private.open_step o where o.due = today;
        end if;
      end loop;
    end if;
  exception when others then bad := bad || ' day: ' || sqlerrm; end;

  if seed and bad = '' then insert into private.notify_state values ('seeded', now()::text) on conflict (key) do nothing; end if;
  insert into private.notify_state values ('finder_at', now()::text), ('finder_error', bad) on conflict (key) do update set value = excluded.value;
  return jsonb_build_object('first_run', seed, 'new', (select count(*) from private.notify_event where id > before), 'error', bad);
end $$;

-- the timetable: look, then wake the sender. The secret is read here and is never part of the job's text.
create or replace function private.notify_run() returns void language plpgsql security definer set search_path = '' as $$
declare k text := (select decrypted_secret from vault.decrypted_secrets where name = 'notify_cron');
begin
  perform private.notify_collect();
  if k is null then raise exception 'no sender secret'; end if;
  perform net.http_post(url := 'https://zoojmmcdnyciadzktqnx.supabase.co/functions/v1/notify', body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-notify-cron', k), timeout_milliseconds := 60000);
end $$;

-- a second job looks after the first: a line in the bell when it stands still or fails, at most once a day; old lines go
create or replace function private.notify_watchdog() returns text language plpgsql security definer set search_path = '' as $$
declare why text;
begin
  why := case
    when coalesce((select value::timestamptz from private.notify_state where key = 'finder_at'), '-infinity') < now() - interval '30 minutes' then 'the timetable has stopped'
    when coalesce((select value::timestamptz from private.notify_state where key = 'sender_at'), '-infinity') < now() - interval '30 minutes' then 'the sender does not answer'
    when coalesce((select value from private.notify_state where key = 'finder_error'), '') <> '' then 'a part of the finder fails:' || (select left(value, 160) from private.notify_state where key = 'finder_error')
    when exists (select 1 from private.notify_delivery where status = 'failed' and due_at > now() - interval '1 day') then 'a message could not be delivered after five tries' end;
  if why is not null and not exists (select 1 from public.audit_log where table_name = 'notifications' and at > now() - interval '1 day') then
    insert into public.audit_log (at, table_name, op, row_id, summary) values (now(), 'notifications', 'alert', 'notify', '⚠ Notifications: ' || why || '. Ask Claude to look at it.');
  end if;
  delete from private.work_mark where at < now() - interval '3 days';
  delete from private.notify_event where created_at < now() - case when kind in ('court', 'deadline') then interval '400 days' else interval '60 days' end;
  return why;
end $$;
revoke execute on function private.who_did(timestamptz), private.notify_collect(timestamptz), private.notify_run(), private.notify_watchdog() from public, anon, authenticated;
