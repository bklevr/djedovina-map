-- Djedovina · alerts for every saved property, and a daily reading of the land registry (1 Jan 2027, asked for by David)
-- "Ours" = linked to a saved property or watched. New here: an owner change on any saved property (before, only
-- on a watched sheet), a new note or document on it, and every change in its folio or in the court files on it.

create or replace function private.is_our_unit(p_unit bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_watched_unit(p_unit)
      or exists (select 1 from public.parcel_lr pl join public.prospect_parcel pp on pp.parcel_id = pl.parcel_id where pl.lr_unit_id = p_unit)
$$;
revoke execute on function private.is_our_unit(bigint) from public, anon, authenticated;

-- the finder asks "ours" instead of "watched", in both places it asks
do $$
declare src text := pg_get_functiondef('private.notify_collect(timestamptz)'::regprocedure); n int;
begin
  n := (length(src) - length(replace(src, 'public.is_watched_unit(', ''))) / length('public.is_watched_unit(');
  if n = 2 then execute replace(src, 'public.is_watched_unit(', 'private.is_our_unit(');
  elsif src not like '%private.is_our_unit(%' then raise exception 'notify_collect is not the version this was written for'; end if;
end $$;

-- the last reading of each folio and court file. Private: only the functions below touch it.
create table if not exists private.register_watch (
  key text primary key, kind text not null check (kind in ('folio', 'file')), prospect_id bigint, label text not null, snap jsonb not null,
  first_at timestamptz not null default now(), checked_at timestamptz not null default now(), changed_at timestamptz);
alter table private.register_watch enable row level security;
revoke all on private.register_watch from public, anon, authenticated;

create or replace function public.register_is_cron(p_secret text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_secret) >= 32 and (select sha256(convert_to(decrypted_secret, 'utf8')) from vault.decrypted_secrets where name = 'register_cron') = sha256(convert_to(p_secret, 'utf8')), false)
$$;
-- what to read: every parcel of every saved property, and the files not yet archived
create or replace function public.register_targets() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'parcels', coalesce((select jsonb_agg(jsonb_build_object('prospect_id', x.prospect_id, 'parcel_no', p.parcel_no, 'ko_code', split_part(p.nat_ref, '-', 1)) order by p.id)
      from (select pp.parcel_id, min(pp.prospect_id) prospect_id from public.prospect_parcel pp group by 1) x join public.parcel p on p.id = x.parcel_id where p.nat_ref like '%-%'), '[]'),
    'files', coalesce((select jsonb_agg(jsonb_build_object('key', w.key, 'prospect_id', w.prospect_id)) from private.register_watch w
      where w.kind = 'file' and w.snap ->> 'status' is distinct from 'ARHIVIRANJE' and exists (select 1 from public.prospect r where r.id = w.prospect_id)), '[]'),
    'closed', coalesce((select jsonb_agg(w.key) from private.register_watch w where w.kind = 'file' and w.snap ->> 'status' = 'ARHIVIRANJE'), '[]'))
$$;
-- old and new, in words. A list says what came and what went; a single value says from what to what.
create or replace function private.register_diff(p_old jsonb, p_new jsonb) returns text language sql immutable set search_path = '' as $$
  select string_agg(case when jsonb_typeof(n.value) = 'array' or jsonb_typeof(p_old -> n.key) = 'array'
      then n.key || ': ' || concat_ws('; ',
        (select 'new ' || string_agg('"' || left(a.v, 400) || '"', ', ') from jsonb_array_elements_text(case when jsonb_typeof(n.value) = 'array' then n.value else '[]' end) a(v) where not coalesce(p_old -> n.key, '[]') ? a.v),
        (select 'gone ' || string_agg('"' || left(g.v, 400) || '"', ', ') from jsonb_array_elements_text(case when jsonb_typeof(p_old -> n.key) = 'array' then p_old -> n.key else '[]' end) g(v) where not n.value ? g.v))
      else n.key || ': ' || coalesce(p_old ->> n.key, 'empty') || ' → ' || coalesce(n.value #>> '{}', 'empty') end, ' · '
      order by array_position(array['owners', 'decision', 'decided', 'open files', 'status', 'last file', 'entries', 'encumbrances', 'plots'], n.key))
  from jsonb_each(p_new) n where n.value is distinct from (p_old -> n.key)
$$;
-- compare, keep, write it in the property's history and tell the phones. The first reading is only kept.
create or replace function public.register_save(p_rows jsonb, p_errors jsonb default '[]') returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; was private.register_watch; d text; j bigint; pname text; n_new int := 0; n_chg int := 0; today date := (now() at time zone 'Europe/Zagreb')::date;
begin
  for r in select x ->> 'key' key, x ->> 'kind' kind, (x ->> 'prospect_id')::bigint prospect_id, x ->> 'label' label, x -> 'snap' snap from jsonb_array_elements(p_rows) x loop
    select * into was from private.register_watch w where w.key = r.key for update;
    if not found then
      insert into private.register_watch (key, kind, prospect_id, label, snap) values (r.key, r.kind, r.prospect_id, r.label, r.snap);
      n_new := n_new + 1; continue;
    end if;
    d := private.register_diff(was.snap, r.snap);
    update private.register_watch w set snap = r.snap, label = r.label, prospect_id = r.prospect_id, checked_at = now(), changed_at = case when d is null then w.changed_at else now() end where w.key = r.key;
    if d is null then continue; end if;
    n_chg := n_chg + 1;
    select p.name into pname from public.prospect p where p.id = r.prospect_id;
    insert into public.journal (prospect_id, entry_date, text) values (r.prospect_id, today, '🏛 ' || r.label || ' changed in the land registry. ' || d) returning id into j;
    insert into private.notify_event (ref, kind, title) values ('note:' || j, 'team', 'seen') on conflict (ref) do nothing; -- the alert below is enough
    perform private.notify_add('register:' || r.key || ':' || j, case when was.snap -> 'owners' is distinct from r.snap -> 'owners' then 'owner' else 'court' end,
      '🏛 ' || coalesce(pname, 'Saved property') || ': ' || r.label || ' changed', d,
      '🏛 ' || coalesce(pname, 'Spremljena nekretnina') || ': promjena, ' || replace(replace(r.label, 'Court file', 'spis'), 'Folio', 'uložak'), d, '/#/prospect/' || r.prospect_id);
  end loop;
  insert into private.notify_state values ('register_at', now()::text), ('register_error', coalesce(nullif(p_errors, '[]')::text, '')) on conflict (key) do update set value = excluded.value;
  return jsonb_build_object('new', n_new, 'changed', n_chg);
end $$;
revoke execute on function private.register_diff(jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.register_is_cron(text), public.register_targets(), public.register_save(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.register_is_cron(text), public.register_targets(), public.register_save(jsonb, jsonb) to service_role;

-- a new note or document on a saved property, and a warning when the register has not been read for two days
create or replace function private.notify_ours() returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select j.id, j.text, j.prospect_id, j.created_at, p.name from public.journal j join public.prospect p on p.id = j.prospect_id
      where j.created_at between now() - interval '2 days' and now() - interval '1 minute' loop
    perform private.notify_add('note:' || r.id, 'team', '📝 ' || r.name || ': new note', r.text, '📝 ' || r.name || ': nova bilješka', r.text, '/#/prospect/' || r.prospect_id, private.who_did(r.created_at));
  end loop;
  for r in select d.id, d.file_name, d.prospect_id, d.uploaded_at, p.name from public.document d join public.prospect p on p.id = d.prospect_id
      where d.uploaded_at between now() - interval '2 days' and now() - interval '1 minute' loop
    perform private.notify_add('doc:' || r.id, 'team', '📄 ' || r.name || ': new document', r.file_name, '📄 ' || r.name || ': novi dokument', r.file_name, '/#/prospect/' || r.prospect_id, private.who_did(r.uploaded_at));
  end loop;
  for r in select p.id, p.name, min(w.checked_at) at from private.register_watch w join public.prospect p on p.id = w.prospect_id
      where w.checked_at < now() - interval '2 days' and not (w.kind = 'file' and w.snap ->> 'status' = 'ARHIVIRANJE') group by 1, 2 loop
    perform private.notify_add('register-late:' || r.id || ':' || to_char(now(), 'IYYY-IW'), 'court', '⚠️ ' || r.name || ': the land registry could not be read', 'Last read ' || to_char(r.at at time zone 'Europe/Zagreb', 'DD Mon YYYY') || '. Ask Claude to look at it.',
      '⚠️ ' || r.name || ': zemljišna knjiga nije pročitana', 'Zadnje čitanje ' || to_char(r.at at time zone 'Europe/Zagreb', 'DD.MM.YYYY.'), '/#/prospect/' || r.id);
  end loop;
end $$;
create or replace function private.register_run() returns void language plpgsql security definer set search_path = '' as $$
declare k text := (select decrypted_secret from vault.decrypted_secrets where name = 'register_cron');
begin
  if k is null then raise exception 'no reader secret'; end if;
  perform net.http_post(url := 'https://zoojmmcdnyciadzktqnx.supabase.co/functions/v1/register-watch', body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-register-cron', k), timeout_milliseconds := 140000);
end $$;
create or replace function private.notify_run() returns void language plpgsql security definer set search_path = '' as $$
declare k text := (select decrypted_secret from vault.decrypted_secrets where name = 'notify_cron');
begin
  begin perform private.notify_ours(); exception when others then raise warning 'notify_ours: %', sqlerrm; end;
  perform private.notify_collect();
  if k is null then raise exception 'no sender secret'; end if;
  perform net.http_post(url := 'https://zoojmmcdnyciadzktqnx.supabase.co/functions/v1/notify', body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-notify-cron', k), timeout_milliseconds := 60000);
end $$;
revoke execute on function private.notify_ours(), private.register_run(), private.notify_run() from public, anon, authenticated;

-- what exists today is not news
insert into private.notify_event (ref, kind, title) select 'note:' || id, 'team', 'seen' from public.journal where created_at > now() - interval '3 days'
  union all select 'doc:' || id, 'team', 'seen' from public.document where uploaded_at > now() - interval '3 days'
  union all select 'owner:' || id, 'owner', 'seen' from public.change_event where detected_at > now() - interval '3 days' and private.is_our_unit(lr_unit_id)
  on conflict (ref) do nothing;
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'register_cron') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'register_cron', 'Land registry reader: proof that the timetable is calling');
  end if;
end $$;
