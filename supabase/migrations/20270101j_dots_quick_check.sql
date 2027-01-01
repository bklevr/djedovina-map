-- Djedovina · the dots: the freshness check looked at all 138,315 plots, once per saved plot (5 s, measured live on 1 Jan 2027).
-- Now it looks at the saved plots only, once. New plots come in with the daily remake.
create or replace function private.dots_sig() returns text language sql stable set search_path = '' as $$
  select md5(coalesce((select string_agg(pp.parcel_id || ':' || r.stage, ',' order by pp.parcel_id, r.id) from public.prospect_parcel pp join public.prospect r on r.id = pp.prospect_id), ''))
$$;
create or replace function public.map_parcel_dots() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c private.dots_copy;
begin
  select * into c from private.dots_copy;
  if c.d is null then return public.map_parcel_dots_live(); end if;
  if c.sig = private.dots_sig() then return c.d; end if;
  return c.d || coalesce((select jsonb_agg(jsonb_build_array(round(public.st_x(p.centroid_wgs84)::numeric, 5), round(public.st_y(p.centroid_wgs84)::numeric, 5), r.stage))
    from public.prospect_parcel pp join public.prospect r on r.id = pp.prospect_id join public.parcel p on p.id = pp.parcel_id where p.centroid_wgs84 is not null), '[]'::jsonb);
end $$;
revoke execute on function public.map_parcel_dots(), private.dots_sig() from public, anon, authenticated;
grant execute on function public.map_parcel_dots() to service_role;
update private.dots_copy set sig = private.dots_sig() where one;
-- after the weekly tidy the table is vacuumed, so that the indexes can answer alone
select cron.schedule('parcel-vacuum-weekly', '35 3 * * 0', 'vacuum (analyze) public.parcel');
