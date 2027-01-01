-- Djedovina · court notices that can be matched (1 Jan 2027, David: "finish everything")
-- Before: no notice was ever matched. The harvester wiped the text every hour, never asked for the title under which the
-- Split land registry publishes ("Rješenje i oglas"), and the matcher looked only at the first cadastral number.
-- Now the whole text is kept (private, without tax numbers) and every plot and folio in it is compared with what we
-- know: the plot numbers of the cadastre, those of the land registry, and the folios.

-- the land-registry side of a saved plot, where it differs from the cadastre (read in the public register on 1 Jan 2027)
create table if not exists private.land_ref (parcel_id bigint primary key references public.parcel (id) on delete cascade, lr_plot text not null, folio text not null);
alter table private.land_ref enable row level security;
revoke all on private.land_ref from public, anon, authenticated;
insert into private.land_ref values (24541, '1245/4', '905'), (24672, '1245/5', '905'), (31182, '267', '281'), (117235, '1422/1', '70003548'), (117236, '1422/2', '21295'), (22975, '2206/1', '2817'), (66178, '5861/13', '3568')
  on conflict (parcel_id) do update set lr_plot = excluded.lr_plot, folio = excluded.folio;

create table if not exists private.notice_text (notice_id bigint primary key references public.notice (id) on delete cascade, body text, note text, tries int not null default 1, read_at timestamptz not null default now());
alter table private.notice_text enable row level security;
revoke all on private.notice_text from public, anon, authenticated;

-- every plot and folio named in a text, each with the cadastral municipality named nearest to it
create or replace function private.notice_refs(p_text text) returns table (ko text, kind text, no text) language sql immutable set search_path = '' as $$
  with t as (select regexp_replace(upper(coalesce(p_text, '')), '\s+', ' ', 'g') s),
  k as (select m.pos, m.name from t cross join lateral (
      select x.name, strpos(substr(t.s, 1), x.hit) pos from (select distinct (r)[1] hit, (r)[2] name from regexp_matches(t.s, '((?:K\. ?O\.?|KO|KATASTARSK[A-ZČĆŽŠĐ]* OPĆIN[A-ZČĆŽŠĐ]*)[ :,]*([A-ZČĆŽŠĐ]{3,}(?: [A-ZČĆŽŠĐ]{3,}){0,2}))', 'g') r) x) m),
  n as (
    select 'plot' kind, unnest(regexp_matches(r[1], '\d+(?:/\d+)?', 'g')) no, strpos(t.s, r[1]) pos from t cross join lateral regexp_matches(t.s,
      '((?:(?:Z\.? ?)?K\.? ?Č\.? ?(?:BR|ZEM|ZGR)?\.?|ČKBR\.?|Č(?:EST)?\.? ?(?:BR|ZEM|ZGR)\.?|ČEST\.?|ČESTIC[A-ZČĆŽŠĐ]*(?: (?:BR\.?|BROJ|ZEMLJE|ZEMLJIŠTA))*)[ :*]*\d+(?:/\d+)?(?:(?: ?[,;] ?| I | TE )(?:[A-ZČĆŽŠĐ.]{1,6} ?){0,2}\*?\d+(?:/\d+)?)*)', 'g') r
    union all
    select 'folio', unnest(regexp_matches(r[1], '\d+', 'g')), strpos(t.s, r[1]) from t cross join lateral regexp_matches(t.s,
      '((?:Z\. ?K\. ?U\.?|ZK\.? ?U?L?\.?|Z\. ?U\.?|(?:ZK\.? |ZEMLJIŠNOKNJIŽN[A-ZČĆŽŠĐ]* |ZEMLJIŠNO KNJIŽN[A-ZČĆŽŠĐ]* )?UL(?:OŽ[A-ZČĆŽŠĐ]*|OŠ[A-ZČĆŽŠĐ]*|\.))(?: ?(?:BR\.?|BROJ))?[ :]*\d+(?:(?: ?, ?| I )\d+)*)', 'g') r)
  select distinct (select k.name from k order by abs(k.pos - n.pos) limit 1), n.kind, n.no from n
$$;
-- the first of our plots that a text names, else any plot we know by its cadastral number
create or replace function private.notice_find(p_text text) returns bigint language sql stable security definer set search_path = '' as $$
  with r as (select * from private.notice_refs(p_text)),
  ko as (select k.id, upper(k.name) name from public.cadastral_municipality k where k.name not like 'KO %'),
  h as (
    select p.id, 1 rank from private.land_ref l join public.parcel p on p.id = l.parcel_id join ko on ko.id = p.ko_id
      join r on r.ko ~ ('^' || ko.name || '( |$)') and ((r.kind = 'plot' and r.no in (l.lr_plot, p.parcel_no)) or (r.kind = 'folio' and r.no = l.folio))
      where exists (select 1 from public.prospect_parcel pp where pp.parcel_id = p.id)
    union all
    select p.id, case when exists (select 1 from public.prospect_parcel pp where pp.parcel_id = p.id) then 1 else 2 end
      from r join ko on r.ko ~ ('^' || ko.name || '( |$)') join public.parcel p on p.ko_id = ko.id and p.parcel_no = r.no where r.kind = 'plot')
  select id from h order by rank, id limit 1
$$;
-- what is still to be read: Split first, then the rest; a failed one again after six hours, at most five times
create or replace function public.notice_todo(p_limit int default 40) returns table (id bigint, source_url text) language sql stable security definer set search_path = '' as $$
  select n.id, n.source_url from public.notice n left join private.notice_text x on x.notice_id = n.id
  where n.source_url not like '%#%' and n.source_url like 'https://e-oglasna.pravosudje.hr/api/%' and (n.expires_at is null or n.expires_at >= current_date)
    and (x.notice_id is null or (x.note like 'error%' and x.tries < 5 and x.read_at < now() - interval '6 hours'))
  order by (n.court ilike '%split%') desc, n.published_at desc nulls last limit least(p_limit, 60)
$$;
create or replace function public.notice_read(p_id bigint, p_text text, p_note text default null) returns bigint language plpgsql security definer set search_path = '' as $$
declare hit bigint;
begin
  insert into private.notice_text (notice_id, body, note) values (p_id, nullif(p_text, ''), p_note)
    on conflict (notice_id) do update set body = excluded.body, note = excluded.note, tries = private.notice_text.tries + 1, read_at = now();
  hit := private.notice_find(p_text);
  update public.notice n set match_attempted_at = now(), body_snippet = coalesce(nullif(left(p_text, 600), ''), n.body_snippet), matched_parcel = coalesce(hit, n.matched_parcel),
    ko_hint = coalesce((select r.ko from private.notice_refs(p_text) r where r.ko is not null limit 1), n.ko_hint) where n.id = p_id;
  return hit;
end $$;
revoke execute on function private.notice_refs(text), private.notice_find(text) from public, anon, authenticated;
revoke execute on function public.notice_todo(int), public.notice_read(bigint, text, text) from public, anon, authenticated;
grant execute on function public.notice_todo(int), public.notice_read(bigint, text, text) to service_role;
