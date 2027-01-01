-- Djedovina · saving a plot links that plot, once (1 Jan 2027, asked for by David)
-- Before: the plot under the centre point was linked. An odd-shaped plot can have its centre outside itself, so Klis 6363/2
-- was linked to its neighbour. And a second press made a second property.
create or replace function public.add_prospect_at(p_label text, p_lat numeric, p_lon numeric) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint; v_pid bigint; v_pno text; m text[] := regexp_match(p_label, '^Parcel (\*?[0-9]+(?:/[0-9]+)?), (.+)$');
  pt public.geometry := public.st_transform(public.st_setsrid(public.st_makepoint(p_lon::float8, p_lat::float8), 4326), 3765);
begin
  perform pg_advisory_xact_lock(hashtext('add_prospect:' || p_label)); -- two presses at once wait for each other
  if m is not null then -- the label names the plot: take exactly that one
    select p.id, p.parcel_no into v_pid, v_pno from public.parcel p join public.cadastral_municipality k on k.id = p.ko_id
      where p.parcel_no = m[1] and upper(k.name) = upper(trim(m[2])) order by p.id limit 1;
    select pp.prospect_id into v_id from public.prospect_parcel pp where pp.parcel_id = v_pid order by pp.prospect_id limit 1;
  else
    select r.id into v_id from public.prospect r where r.name = left(p_label, 200) and abs(r.lat - p_lat) < 0.00001 and abs(r.lon - p_lon) < 0.00001 order by r.id limit 1;
  end if;
  if v_id is not null then
    return jsonb_build_object('prospect_id', v_id, 'linked_parcel', v_pno, 'existed', true);
  end if;
  insert into public.prospect (name, stage, lat, lon, address) values (left(p_label, 200), 1, p_lat, p_lon, p_label) returning id into v_id;
  if m is null then -- an address or a pin: the plot under it. A named plot we do not know stays a pin, never its neighbour
    select p.id, p.parcel_no into v_pid, v_pno from public.parcel p where p.geom is not null and public.st_contains(p.geom, pt) limit 1;
  end if;
  if v_pid is not null then insert into public.prospect_parcel (prospect_id, parcel_id) values (v_id, v_pid) on conflict do nothing; end if;
  insert into public.journal (prospect_id, text) values (v_id, 'Added from the map search: ' || p_label || ' — Djedovina map app, ' || to_char(now() at time zone 'Europe/Zagreb', 'DD Mon YYYY HH24:MI'));
  return jsonb_build_object('prospect_id', v_id, 'linked_parcel', v_pno);
end $$;
revoke execute on function public.add_prospect_at(text, numeric, numeric) from public, anon, authenticated;
grant execute on function public.add_prospect_at(text, numeric, numeric) to service_role;
