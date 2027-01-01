-- Djedovina · matching corrected after reading the first 33 real notices (1 Jan 2027)
-- Real form: "čest. zem. 3276 i čest. zem. 3277 ZU 492 KO Klis". "ZU" without dots is a folio, and a municipality's
-- name starts with a capital letter ("ko" is also the word "who").
create or replace function private.notice_refs(p_text text) returns table (ko text, kind text, no text) language sql immutable set search_path = '' as $$
  with o as (select regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g') s), t as (select upper(s) s from o),
  k as (select distinct upper(r[2]) name, strpos(o.s, r[1]) pos from o cross join lateral regexp_matches(o.s,
      '((?:[Kk]\. ?[Oo]\.?|KO|ko|[Kk]atastarsk[a-zčćžšđ]* [Oo]pćin[a-zčćžšđ]*)[ :,]*([A-ZČĆŽŠĐ][A-ZČĆŽŠĐa-zčćžšđ]{2,}(?: [A-ZČĆŽŠĐ][A-ZČĆŽŠĐa-zčćžšđ]{2,}){0,2}))', 'g') r),
  n as (
    select 'plot' kind, unnest(regexp_matches(r[1], '\d+(?:/\d+)?', 'g')) no, strpos(t.s, r[1]) pos from t cross join lateral regexp_matches(t.s,
      '((?:(?:Z\.? ?)?K\.? ?Č\.? ?(?:BR|ZEM|ZGR)?\.?|ČKBR\.?|Č(?:EST)?\.? ?(?:BR|ZEM|ZGR)\.?|ČEST\.?|ČESTIC[A-ZČĆŽŠĐ]*(?: (?:BR\.?|BROJ|ZEMLJE|ZEMLJIŠTA))*)[ :*]*\d+(?:/\d+)?(?:(?: ?[,;] ?| I | TE )(?:[A-ZČĆŽŠĐ.]{1,6} ?){0,2}\*?\d+(?:/\d+)?)*)', 'g') r
    union all
    select 'folio', unnest(regexp_matches(r[1], '\d+', 'g')), strpos(t.s, r[1]) from t cross join lateral regexp_matches(t.s,
      '((?:\mZ\.? ?K?\.? ?U\.?|\mZ\.?K\.? ?UL?\.?|\mUL(?:OŽ[A-ZČĆŽŠĐ]*|OŠ[A-ZČĆŽŠĐ]*|\.))(?: ?(?:BR\.?|BROJ))?[ :]*\d+(?:(?: ?, ?| I )\d+)*)', 'g') r)
  select distinct (select k.name from k order by abs(k.pos - n.pos) limit 1), n.kind, n.no from n
$$;
-- the alert says what the board really holds: title corrections and other decisions of the land registry
do $$
declare src text := pg_get_functiondef('private.notify_collect(timestamptz)'::regprocedure);
begin
  if src like '%else ''Title correction'' end%' then
    execute replace(replace(src, 'else ''Title correction'' end', 'else ''Land registry decision'' end'), 'else ''Ispravni postupak'' end', 'else ''Rješenje zemljišne knjige'' end');
  elsif src not like '%Land registry decision%' then raise exception 'notify_collect is not the version this was written for'; end if;
end $$;
-- a better matcher looks again at everything already read
update public.notice n set matched_parcel = f.hit, ko_hint = coalesce(f.ko, n.ko_hint)
  from (select x.notice_id, private.notice_find(x.body) hit, (select r.ko from private.notice_refs(x.body) r where r.ko is not null limit 1) ko from private.notice_text x where x.body is not null) f
  where f.notice_id = n.id and (n.matched_parcel is distinct from f.hit);
-- the reader runs every six minutes: about 660 of the 1000 calls an hour the board allows, until it has caught up
select cron.alter_job(jobid, schedule := '4-59/6 * * * *') from cron.job where jobname = 'match-notices-30min';
