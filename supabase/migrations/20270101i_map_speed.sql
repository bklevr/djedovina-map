-- Djedovina · a screen of plots in well under a second (1 Jan 2027, David: "make sure it's as fast as possible")
-- Measured: one desktop screen took 6.0 s, of which 3.5 s was reading 6,340 plots from all over the disk.

-- 1. neighbours are stored next to each other; done again every Sunday at 03:25 UTC (the table is locked for some seconds)
cluster public.parcel using parcel_geom_gix;
analyze public.parcel;
select cron.schedule('parcel-tidy-weekly', '25 3 * * 0', 'cluster public.parcel using parcel_geom_gix');

create index if not exists lr_unit_read_idx on public.lr_unit (id) where extract_read_at is not null;

-- 2. the answer is put together as text, without empty fields. Same content for the app.
drop function public.map_parcels_bbox_geojson(double precision, double precision, double precision, double precision, integer);
create function public.map_parcels_bbox_geojson(p_minlon double precision, p_minlat double precision, p_maxlon double precision, p_maxlat double precision, p_limit integer default 15000)
returns json language sql stable security definer set search_path to '' as $$
with hit as materialized (
  select p.id, p.geom, p.parcel_no, p.nat_ref, p.area_m2, p.ko_id, p.zoning, p.score, p.frag, p.buildable_status, p.centroid_wgs84
  from public.parcel p
  where p.geom is not null and p.geom operator(public.&&) public.st_transform(public.st_makeenvelope(p_minlon, p_minlat, p_maxlon, p_maxlat, 4326), 3765)
  limit p_limit)
select ('{"type":"FeatureCollection","truncated":' || ((select count(*) from hit) >= p_limit)::text || ',"features":[' || coalesce(string_agg(
  '{"type":"Feature","id":' || h.id || ',"geometry":' || public.st_asgeojson(public.st_transform(h.geom, 4326), 6) || ',"properties":'
  || json_strip_nulls(json_build_object('parcel_no', h.parcel_no, 'nat_ref', h.nat_ref, 'area_m2', h.area_m2, 'ko', k.name, 'zoning', h.zoning, 'score', h.score, 'frag', h.frag,
       'buildable', h.buildable_status, 'stage', pr.stage, 'prospect', pr.name, 'read', nullif(coalesce(o.read, false), false), 'owners_known', coalesce(o.n, 0),
       'lat', round(public.st_y(h.centroid_wgs84)::numeric, 6), 'lon', round(public.st_x(h.centroid_wgs84)::numeric, 6)))::text || '}', ','), '') || ']}')::json
from hit h
left join public.cadastral_municipality k on k.id = h.ko_id
left join lateral ( -- answered from small indexes alone, without opening the owner lines on the disk
  select sum((select count(*) from public.owner_entry oe where oe.lr_unit_id = pl.lr_unit_id and oe.ended_at is null)) n,
         bool_or(exists (select 1 from public.lr_unit lu where lu.id = pl.lr_unit_id and lu.extract_read_at is not null)) read
  from public.parcel_lr pl where pl.parcel_id = h.id) o on true
left join lateral (select r.stage, r.name from public.prospect_parcel pp join public.prospect r on r.id = pp.prospect_id where pp.parcel_id = h.id order by r.id limit 1) pr on true
$$;
revoke execute on function public.map_parcels_bbox_geojson(double precision, double precision, double precision, double precision, integer) from public, anon, authenticated;
grant execute on function public.map_parcels_bbox_geojson(double precision, double precision, double precision, double precision, integer) to service_role;

-- 3. the zoomed-out dots took 7 s each time: the same function now fills a kept copy, and saved plots are laid on top fresh
alter function public.map_parcel_dots() rename to map_parcel_dots_live;
create table if not exists private.dots_copy (one boolean primary key default true check (one), d jsonb not null, sig text not null, at timestamptz not null default now());
alter table private.dots_copy enable row level security;
revoke all on private.dots_copy from public, anon, authenticated;
create or replace function private.dots_sig() returns text language sql stable set search_path = '' as $$
  select md5(coalesce((select string_agg(pp.parcel_id || ':' || r.stage, ',' order by pp.parcel_id, r.id) from public.prospect_parcel pp join public.prospect r on r.id = pp.prospect_id), '')) || (select count(*) from public.parcel)
$$;
create or replace function private.dots_refresh(p_force boolean default false) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not p_force and exists (select 1 from private.dots_copy c where c.sig = private.dots_sig() and c.at > now() - interval '24 hours') then return 'same'; end if;
  insert into private.dots_copy (one, d, sig) values (true, public.map_parcel_dots_live(), private.dots_sig())
    on conflict (one) do update set d = excluded.d, sig = excluded.sig, at = now();
  return 'made';
end $$;
create function public.map_parcel_dots() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select c.d || coalesce((select jsonb_agg(jsonb_build_array(round(public.st_x(p.centroid_wgs84)::numeric, 5), round(public.st_y(p.centroid_wgs84)::numeric, 5), r.stage))
    from public.prospect_parcel pp join public.prospect r on r.id = pp.prospect_id join public.parcel p on p.id = pp.parcel_id where p.centroid_wgs84 is not null and c.sig <> private.dots_sig()), '[]'::jsonb)
    from private.dots_copy c), public.map_parcel_dots_live())
$$;
revoke execute on function public.map_parcel_dots(), public.map_parcel_dots_live(), private.dots_sig(), private.dots_refresh(boolean) from public, anon, authenticated;
grant execute on function public.map_parcel_dots() to service_role;
select private.dots_refresh(true);
select cron.schedule('dots-copy-10min', '6-59/10 * * * *', 'select private.dots_refresh()');
-- afterwards, outside a transaction: vacuum (analyze) public.parcel_lr, public.owner_entry, public.lr_unit;
