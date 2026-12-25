-- Applied 25 Dec 2026. The nightly job rewrote every parcel even when nothing had changed, which bloated the database.
create or replace function public.refresh_fragmentation() returns integer language sql security definer set search_path to 'public' as $function$
with fam as (
  select ko_id, split_part(parcel_no, '/', 1) as root, count(*) as n
  from parcel where geom is not null group by 1, 2
)
update parcel p set frag = f.n
from fam f
where f.ko_id = p.ko_id and split_part(p.parcel_no, '/', 1) = f.root
  and p.frag is distinct from f.n -- only real changes
returning 1;
$function$;
