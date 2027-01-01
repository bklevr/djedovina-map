-- Djedovina · who is who on a property card (1 Jan 2027)
-- The registered owner, the person the cadastre lists, and everyone with a case on the plot, with the state of that case.
-- People's names are in the private database only, never in this repository.
create table if not exists private.land_case (
  id bigint generated always as identity primary key, prospect_id bigint not null references public.prospect (id) on delete cascade,
  case_no text not null, who text, about text not null, about_hr text not null, status text not null, status_hr text not null,
  state text not null check (state in ('open', 'granted', 'rejected', 'noted')), ours text not null check (ours in ('plot', 'other', 'unknown')),
  received date, decided date, read_on date not null, unique (prospect_id, case_no));
alter table private.land_case enable row level security;
revoke all on private.land_case from public, anon, authenticated;
do $$
declare src text := pg_get_functiondef('public.prospect_history(bigint)'::regprocedure); a text := '''cadastre_read'', (';
begin
  if src like '%''cases'', (%' then return; end if;
  if (length(src) - length(replace(src, a, ''))) / length(a) <> 1 then raise exception 'prospect_history is not the version this was written for'; end if;
  execute replace(src, a, $q$'owners', (select jsonb_agg(jsonb_build_object('unit_no', u.unit_no, 'name', o.name_raw, 'share', o.share_text, 'note', o.note) order by u.unit_no, o.id)
               from fol join public.lr_unit u on u.id = fol.lr_unit_id join public.owner_entry o on o.lr_unit_id = u.id and o.ended_at is null),
    'cases', (select jsonb_agg(jsonb_build_object('case_no', c.case_no, 'who', c.who, 'about', c.about, 'about_hr', c.about_hr, 'status', c.status, 'status_hr', c.status_hr, 'state', c.state, 'ours', c.ours, 'received', c.received, 'decided', c.decided, 'read_on', c.read_on)
               order by array_position(array['plot', 'unknown', 'other'], c.ours), c.received desc) from private.land_case c where c.prospect_id = p_id),
    $q$ || a);
end $$;
revoke all on function public.prospect_history(bigint) from public, anon;
grant execute on function public.prospect_history(bigint) to authenticated;
