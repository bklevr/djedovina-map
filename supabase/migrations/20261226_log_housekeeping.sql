-- Djedovina · logs that stay small by themselves (26 Dec 2026, approved by David)
--
-- The harvest copied every holder and every sheet it saved into audit_log: 272,246 lines, 111 MB,
-- each one a copy of a row that still exists. This migration (1) stops those copies at the source,
-- (2) adds a nightly clean-up, (3) puts a warning in the bell before the database is full.
-- Changes made by people, and changes and removals found by the harvest, are logged as before.

-- 1. the harvest's own first saves are not logged; everything else is
drop trigger if exists owner_entry_audit on public.owner_entry;
drop trigger if exists owner_entry_audit_insert on public.owner_entry;
create trigger owner_entry_audit after update or delete on public.owner_entry
  for each row execute function public.audit_trigger();
create trigger owner_entry_audit_insert after insert on public.owner_entry
  for each row when (new.source is distinct from 'cadastre') execute function public.audit_trigger();

drop trigger if exists lr_unit_audit on public.lr_unit;
drop trigger if exists lr_unit_audit_insert on public.lr_unit;
create trigger lr_unit_audit after update or delete on public.lr_unit
  for each row execute function public.audit_trigger();
create trigger lr_unit_audit_insert after insert on public.lr_unit
  for each row when (new.unit_no like 'ZK %') execute function public.audit_trigger();

-- 2. nightly clean-up and 3. size warning (85% of the free plan's 500 MB)
create or replace function public.housekeeping(p_limit_mb int default 500) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare n_owner int; n_unit int; n_jobs int; v_mb int;
begin
  delete from audit_log a
   where a.table_name = 'owner_entry' and a.op = 'INSERT' and a.new_row->>'source' = 'cadastre'
     and exists (select 1 from owner_entry o where o.id = (a.new_row->>'id')::bigint);
  get diagnostics n_owner = row_count;
  delete from audit_log a
   where a.table_name = 'lr_unit' and a.op = 'INSERT' and a.new_row->>'unit_no' not like 'ZK %'
     and exists (select 1 from lr_unit u where u.id = (a.new_row->>'id')::bigint);
  get diagnostics n_unit = row_count;
  delete from cron.job_run_details where start_time < now() - interval '14 days';
  get diagnostics n_jobs = row_count;
  select round(sum(pg_database_size(oid)) / 1000000.0)::int into v_mb from pg_database;
  if v_mb >= p_limit_mb * 0.85 and not exists (select 1 from audit_log where table_name = 'database' and at > now() - interval '6 days') then
    insert into audit_log (at, table_name, op, row_id, summary)
    values (now(), 'database', 'alert', 'size', format('⚠ The database is at %s of %s MB. Ask Claude to look at what is growing.', v_mb, p_limit_mb));
  end if;
  return jsonb_build_object('holder_copies', n_owner, 'sheet_copies', n_unit, 'old_job_lines', n_jobs, 'database_mb', v_mb);
end $function$;
revoke all on function public.housekeeping(int) from public, anon, authenticated;
grant execute on function public.housekeeping(int) to service_role;

select cron.schedule('housekeeping-nightly', '50 2 * * *', 'select public.housekeeping()');
