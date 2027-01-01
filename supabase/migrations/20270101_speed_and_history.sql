-- Djedovina · a faster map and the history of a property (1 Jan 2027, asked for by David)
--
-- 1. The map counted a parcel's owners with a full read of owner_entry for every parcel on the screen:
--    the only index on lr_unit_id covers current owners (ended_at is null) and the count did not say so.
--    Saying it makes the index usable (about 16 s became 0.07 s for one screen in Stobreč) and stops
--    counting people who have left the sheet.
create or replace function public.map_parcels_bbox_geojson(p_minlon double precision, p_minlat double precision, p_maxlon double precision, p_maxlat double precision, p_limit integer default 15000)
returns jsonb language sql security definer set search_path to 'public' as $function$
select jsonb_build_object(
  'type','FeatureCollection',
  'features', coalesce(jsonb_agg(f), '[]'::jsonb),
  'truncated', (count(*) >= p_limit)
) from (
  select jsonb_build_object(
    'type','Feature','id', p.id,
    'geometry', st_asgeojson(st_transform(p.geom, 4326), 6)::jsonb,
    'properties', jsonb_build_object(
      'parcel_no', p.parcel_no, 'nat_ref', p.nat_ref, 'area_m2', p.area_m2,
      'ko', km.name, 'zoning', p.zoning, 'score', p.score, 'frag', p.frag,
      'buildable', p.buildable_status,
      'stage', pr.stage, 'prospect', pr.name,
      'read', (exists (select 1 from parcel_lr pl join lr_unit lu on lu.id = pl.lr_unit_id
                       where pl.parcel_id = p.id and lu.extract_read_at is not null)),
      'owners_known', (select count(*) from parcel_lr pl2 join owner_entry oe on oe.lr_unit_id = pl2.lr_unit_id and oe.ended_at is null where pl2.parcel_id = p.id),
      'lat', st_y(p.centroid_wgs84), 'lon', st_x(p.centroid_wgs84)
    )
  ) as f
  from parcel p
  left join cadastral_municipality km on km.id = p.ko_id
  left join prospect_parcel pp on pp.parcel_id = p.id
  left join prospect pr on pr.id = pp.prospect_id
  where p.geom is not null
    and p.geom && st_transform(st_makeenvelope(p_minlon, p_minlat, p_maxlon, p_maxlat, 4326), 3765)
  limit p_limit
) x;
$function$;

-- 2. One dated list per property, from what is already kept: notes, register changes, the audit log with
--    old and new values, court notices, meetings and documents. Read only; approved people only.
create or replace function public.prospect_history(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not private.is_team() then raise exception 'not approved' using errcode = '42501'; end if;
  with par as (select pp.parcel_id from public.prospect_parcel pp where pp.prospect_id = p_id),
  fol as (select distinct pl.lr_unit_id from public.parcel_lr pl join par on par.parcel_id = pl.parcel_id),
  ev as (
    select j.entry_date::timestamp as at, j.created_at as rec, 'note' as kind, j.text as title, null::jsonb as changes, 1 as o from public.journal j where j.prospect_id = p_id
    union all
    select c.detected_at at time zone 'Europe/Zagreb', null, 'register', c.summary, null, 2 from public.change_event c
      where c.lr_unit_id in (select lr_unit_id from fol) or c.parcel_id in (select parcel_id from par)
    union all
    select coalesce(n.published_at::timestamp, n.harvested_at at time zone 'Europe/Zagreb'), n.harvested_at, 'court', concat_ws(' · ', n.case_no, n.title, n.court), null, 3 from public.notice n
      where n.matched_parcel in (select parcel_id from par) or n.matched_lr_unit in (select lr_unit_id from fol)
    union all
    select i.occurred_at at time zone 'Europe/Zagreb', i.created_at, 'meeting', concat_ws(': ', i.title, i.summary), null, 4 from public.crm_interaction i
      where i.prospect_id = p_id or i.parcel_id in (select parcel_id from par)
    union all
    select d.uploaded_at at time zone 'Europe/Zagreb', null, 'document', d.file_name, null, 5 from public.document d where d.prospect_id = p_id
    union all
    select a.at at time zone 'Europe/Zagreb', null, 'change',
        case a.table_name when 'prospect' then 'Property record' when 'prospect_parcel' then 'Linked parcel' when 'task' then 'Task' when 'lr_unit' then 'Folio or sheet' when 'owner_entry' then 'Owner line' else a.table_name end
        || case a.op when 'INSERT' then ' added' when 'DELETE' then ' removed' else ' changed' end
        || coalesce(': ' || case a.table_name
             when 'prospect_parcel' then (select p.parcel_no || ', ' || k.name from public.parcel p join public.cadastral_municipality k on k.id = p.ko_id where p.id = (x.row ->> 'parcel_id')::bigint)
             else coalesce(x.row ->> 'name', x.row ->> 'title', x.row ->> 'unit_no', x.row ->> 'name_raw') end, ''),
        y.ch, 6
      from public.audit_log a
      cross join lateral (select coalesce(a.new_row, a.old_row) as row) x
      cross join lateral (
        select jsonb_agg(jsonb_build_object('field', replace(n.key, '_', ' '), 'old', a.old_row ->> n.key, 'new', n.value)) as ch
        from jsonb_each_text(case when a.op = 'UPDATE' then a.new_row else '{}'::jsonb end) n
        where n.value is distinct from (a.old_row ->> n.key) and n.key not in ('updated_at', 'created_at', 'score', 'person_id', 'first_seen_at')
      ) y
      where ((a.table_name = 'prospect' and x.row ->> 'id' = p_id::text)
          or (a.table_name in ('prospect_parcel', 'task') and x.row ->> 'prospect_id' = p_id::text)
          or (a.table_name = 'lr_unit' and (x.row ->> 'id')::bigint in (select lr_unit_id from fol))
          or (a.table_name = 'owner_entry' and (x.row ->> 'lr_unit_id')::bigint in (select lr_unit_id from fol)))
        and (a.op <> 'UPDATE' or y.ch is not null)
  )
  select jsonb_build_object(
    'parcels', (select jsonb_agg(jsonb_build_object('parcel_no', p.parcel_no, 'ko', k.name, 'area_m2', p.area_m2, 'buildable', p.buildable_status) order by p.parcel_no)
                from par join public.parcel p on p.id = par.parcel_id join public.cadastral_municipality k on k.id = p.ko_id),
    'folios', (select jsonb_agg(jsonb_build_object('unit_no', u.unit_no, 'plomba', u.has_plomba, 'read_at', to_char(u.extract_read_at, 'YYYY-MM-DD'), 'note', u.extract_note) order by u.unit_no)
               from fol join public.lr_unit u on u.id = fol.lr_unit_id),
    'cadastre_read', (select to_char(max(s.updated_at) at time zone 'Europe/Zagreb', 'YYYY-MM-DD') from public.owner_scan s join par on par.parcel_id = s.parcel_id where s.status = 'done'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('day', to_char(e.at, 'YYYY-MM-DD'), 'recorded', to_char(e.rec at time zone 'Europe/Zagreb', 'YYYY-MM-DD'), 'kind', e.kind, 'title', e.title, 'changes', e.changes) order by e.at desc, e.rec desc nulls last, e.o) from ev e), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.prospect_history(bigint) from public, anon;
grant execute on function public.prospect_history(bigint) to authenticated;
