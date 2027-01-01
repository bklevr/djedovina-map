-- Djedovina · a notice names land-registry plot numbers. In Stobreč these differ from the cadastre (267 is 1924/4), so a plot
-- outside our saved properties is matched by number only where a saved plot showed the same number in both registers (1 Jan 2027).
create or replace function private.notice_find(p_text text) returns bigint language sql stable security definer set search_path = '' as $$
  with r as (select * from private.notice_refs(p_text)),
  ko as (select k.id, upper(k.name) name from public.cadastral_municipality k where k.name not like 'KO %'),
  h as (
    select p.id, 1 rank from private.land_ref l join public.parcel p on p.id = l.parcel_id join ko on ko.id = p.ko_id
      join r on r.ko ~ ('^' || ko.name || '( |$)') and ((r.kind = 'plot' and r.no in (l.lr_plot, p.parcel_no)) or (r.kind = 'folio' and r.no = l.folio))
      where exists (select 1 from public.prospect_parcel pp where pp.parcel_id = p.id)
    union all
    select p.id, case when exists (select 1 from public.prospect_parcel pp where pp.parcel_id = p.id) then 1 else 2 end
      from r join ko on r.ko ~ ('^' || ko.name || '( |$)') join public.parcel p on p.ko_id = ko.id and p.parcel_no = r.no
      where r.kind = 'plot' and (exists (select 1 from public.prospect_parcel pp where pp.parcel_id = p.id)
        or ko.name in ('KUČINE', 'KLIS', 'DUGOPOLJE', 'DONJA PODSTRANA')))
  select id from h order by rank, id limit 1
$$;
revoke execute on function private.notice_find(text) from public, anon, authenticated;
update public.notice n set matched_parcel = private.notice_find(x.body) from private.notice_text x
  where x.notice_id = n.id and x.body is not null and n.matched_parcel is distinct from private.notice_find(x.body);
