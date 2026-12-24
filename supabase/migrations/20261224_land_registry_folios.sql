-- Djedovina · keep the two registers apart (24 Dec 2026)
--
-- The harvest stores the cadastre's POSSESSION SHEETS (posjedovni list) in lr_unit, by sheet number.
-- A land-registry FOLIO (zk. uložak) has its own numbering, so folio 905 and sheet 905 of the same
-- municipality are different things. Until now save_extract looked a folio up by the bare number: it
-- could land on somebody else's sheet, delete its holders and replace them. Extracts were also saved
-- with the source 'extract', which the cadastre / land-registry comparison ignores, and extracts
-- without a number overwrote each other.
--
-- From now on a land-registry folio is stored as 'ZK <number>'. No extract had been saved before this
-- migration (checked: 0), so there is nothing to convert. Only functions change; no table, no row.

create or replace function public.lr_folio_no(p_no text, p_parcel_no text) returns text
language sql immutable as $$
  select 'ZK ' || coalesce(nullif(trim(regexp_replace(coalesce(p_no, ''), '^\s*(zk\.?|folio)\s*', '', 'i')), ''), '? ' || coalesce(p_parcel_no, ''))
$$;
revoke all on function public.lr_folio_no(text, text) from public, anon, authenticated;
grant execute on function public.lr_folio_no(text, text) to service_role;

create or replace function public.save_extract(p_parcel_id bigint, p_unit_no text, p_plomba boolean, p_encumbrances text, p_zoning text, p_owners jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_ko bigint; v_parcel_no text; v_no text; v_unit bigint; o jsonb; n int := 0; v_score int; k text; pid bigint; cnt int;
begin
  select ko_id, parcel_no into v_ko, v_parcel_no from parcel where id = p_parcel_id;
  if v_ko is null then return jsonb_build_object('error', 'parcel not found or has no cadastral municipality'); end if;
  v_no := lr_folio_no(p_unit_no, v_parcel_no);
  insert into lr_unit (ko_id, unit_no, has_plomba, encumbrances_summary, extract_read_at)
  values (v_ko, v_no, coalesce(p_plomba, false), nullif(trim(p_encumbrances), ''), now())
  on conflict (ko_id, unit_no) do update
    set has_plomba = excluded.has_plomba, encumbrances_summary = excluded.encumbrances_summary, extract_read_at = now()
  returning id into v_unit;
  insert into parcel_lr (parcel_id, lr_unit_id) values (p_parcel_id, v_unit) on conflict do nothing;
  -- a new reading replaces the previous reading of the same folio, and never a cadastre line
  delete from owner_entry where lr_unit_id = v_unit and source <> 'cadastre';
  for o in select * from jsonb_array_elements(coalesce(p_owners, '[]'::jsonb)) loop
    k := norm_name(coalesce(o->>'name', '')); pid := null;
    if k <> '' then
      select count(*), min(id) into cnt, pid from person where norm_key = k;
      if cnt <> 1 then pid := null; end if;
    end if;
    insert into owner_entry (lr_unit_id, name_raw, share_text, share_frac, address_raw, flag_no_oib, flag_deceased_suspect, flag_abroad, note, source, person_id)
    values (v_unit, coalesce(o->>'name', '?'), o->>'share', parse_share(o->>'share'), o->>'address',
            coalesce((o->>'no_oib')::boolean, false), coalesce((o->>'deceased')::boolean, false), coalesce((o->>'abroad')::boolean, false),
            o->>'note', 'lr_extract', pid);
    n := n + 1;
  end loop;
  if nullif(trim(coalesce(p_zoning, '')), '') is not null then
    update parcel set zoning = p_zoning where id = p_parcel_id;
  end if;
  v_score := compute_parcel_score(p_parcel_id);
  return jsonb_build_object('ok', true, 'lr_unit_id', v_unit, 'owners_saved', n, 'score', v_score);
end $function$;

create or replace function public.ledger_add_holder(p_prospect bigint, p_parcel bigint, p_unit_no text, p_name text, p_share text, p_source text, p_address text)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_parcel bigint; v_parcel_no text; v_unit bigint; v_ko bigint; v_no text; v_source text := coalesce(nullif(p_source, ''), 'manual');
begin
  v_parcel := coalesce(p_parcel, (select pp.parcel_id from prospect_parcel pp where pp.prospect_id = p_prospect order by pp.parcel_id limit 1));
  if v_parcel is null then return jsonb_build_object('error', 'prospect has no linked parcel yet'); end if;
  if nullif(trim(coalesce(p_name, '')), '') is null then return jsonb_build_object('error', 'the holder needs a name'); end if;
  select ko_id, parcel_no into v_ko, v_parcel_no from parcel where id = v_parcel;
  v_no := nullif(trim(coalesce(p_unit_no, '')), '');
  if v_source = 'lr_extract' then
    -- without a number: the parcel's only land-registry folio, when there is exactly one
    if v_no is null then
      select min(lu.unit_no) into v_no from lr_unit lu join parcel_lr pl on pl.lr_unit_id = lu.id
       where pl.parcel_id = v_parcel and lu.unit_no like 'ZK %' having count(*) = 1;
    end if;
    v_no := lr_folio_no(v_no, v_parcel_no);
    select id into v_unit from lr_unit where ko_id = v_ko and unit_no = v_no;
  else
    select lu.id into v_unit from lr_unit lu join parcel_lr pl on pl.lr_unit_id = lu.id
     where pl.parcel_id = v_parcel and (v_no is null or lu.unit_no = v_no) order by lu.id limit 1;
    if v_unit is null and v_no is not null then
      select id into v_unit from lr_unit where ko_id = v_ko and unit_no = v_no;
    end if;
  end if;
  if v_unit is null then
    insert into lr_unit (ko_id, unit_no) values (v_ko, coalesce(v_no, '? ' || v_parcel_no)) returning id into v_unit;
  end if;
  insert into parcel_lr (parcel_id, lr_unit_id) values (v_parcel, v_unit) on conflict do nothing;
  insert into owner_entry (lr_unit_id, name_raw, share_text, share_frac, address_raw, source)
  values (v_unit, trim(p_name), nullif(trim(coalesce(p_share, '')), ''), parse_share(nullif(trim(coalesce(p_share, '')), '')), nullif(trim(coalesce(p_address, '')), ''), v_source);
  perform link_persons_for_prospect(p_prospect);
  insert into journal (prospect_id, text)
  values (p_prospect, 'Title holder recorded: ' || trim(p_name) || coalesce(' (' || p_share || ')', '') || ' — source: ' || v_source);
  return jsonb_build_object('ok', true);
end $function$;

-- Land-registry holders of a folio against the cadastre's holders of the same parcels.
create or replace function public.conflicts_list(p_limit integer default 100)
returns jsonb language sql stable security definer set search_path to 'public' as $function$
  with lr as (
    select oe.lr_unit_id id, array_agg(distinct norm_name(oe.name_raw)) names,
           jsonb_agg(oe.name_raw || ' ' || coalesce(oe.share_text, '') || ' [' || oe.source || ']') shown
      from owner_entry oe where oe.ended_at is null and oe.source in ('lr_extract', 'extract', 'manual', 'court_notice', 'field')
     group by oe.lr_unit_id
  ), u as (
    select lr.id, lu.unit_no, k.name ko, lr.names lr, lr.shown lr_names, c.names cad, c.shown cad_names
      from lr join lr_unit lu on lu.id = lr.id join cadastral_municipality k on k.id = lu.ko_id
      cross join lateral (
        select coalesce(array_agg(distinct norm_name(oe.name_raw)), '{}') names,
               coalesce(jsonb_agg(oe.name_raw || ' ' || coalesce(oe.share_text, '')), '[]'::jsonb) shown
          from owner_entry oe
         where oe.ended_at is null and oe.source = 'cadastre'
           and oe.lr_unit_id in (select b.lr_unit_id from parcel_lr a join parcel_lr b on b.parcel_id = a.parcel_id where a.lr_unit_id = lr.id)
      ) c
  )
  select coalesce(jsonb_agg(jsonb_build_object('lr_unit_id', id, 'unit_no', unit_no, 'ko', ko,
           'only_cadastre', (select coalesce(jsonb_agg(x), '[]'::jsonb) from unnest(cad) x where not (x = any(lr))),
           'only_lr', (select coalesce(jsonb_agg(x), '[]'::jsonb) from unnest(lr) x where not (x = any(cad))),
           'cad_names', cad_names, 'lr_names', lr_names)), '[]'::jsonb)
  from (select * from u where cardinality(cad) > 0 and not (cad <@ lr and lr <@ cad) limit least(greatest(p_limit, 1), 300)) c;
$function$;

-- A person named in both registers is one owner, and a holder who has left the sheet is none.
create or replace function public.compute_parcel_score(p_id bigint)
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare
  v record; s int := 0; owners int; flagged int;
begin
  select p.area_m2, p.zoning, coalesce(m.priority, 3) as prio, p.frag into v
  from parcel p
  left join cadastral_municipality km on km.id = p.ko_id
  left join municipality m on m.id = km.municipality_id
  where p.id = p_id;
  if not found then return null; end if;
  select count(distinct coalesce(nullif(norm_name(oe.name_raw), ''), oe.name_raw)),
         count(distinct coalesce(nullif(norm_name(oe.name_raw), ''), oe.name_raw)) filter (where oe.flag_no_oib or oe.flag_deceased_suspect or oe.flag_abroad)
    into owners, flagged
  from owner_entry oe join parcel_lr pl on pl.lr_unit_id = oe.lr_unit_id
  where pl.parcel_id = p_id and oe.ended_at is null;
  s := s + case when owners >= 10 then 25 when owners >= 5 then 20 when owners >= 2 then 10 when owners = 1 then 2 else 0 end;
  s := s + least(25, flagged * 6);
  s := s + case lower(coalesce(v.zoning, '')) when 'building' then 30 when 'mixed' then 20 when 'agricultural' then 10 when 'forest' then 0 else 5 end;
  s := s + case when v.area_m2 between 300 and 2000 then 12 when v.area_m2 between 2000 and 10000 then 15 when v.area_m2 > 10000 then 6 else 3 end;
  s := s + case v.prio when 1 then 10 when 2 then 5 else 0 end;
  s := s + case when coalesce(v.frag, 0) >= 10 then 5 when coalesce(v.frag, 0) >= 5 then 3 else 0 end;
  update parcel set score = least(s, 100) where id = p_id;
  return least(s, 100);
end $function$;
