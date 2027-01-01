-- Djedovina · the owner reader is paused while the land registry refuses this server (1 Jan 2027, asked for by David:
-- "pause it, but schedule when you're going to turn it back on, and make sure you have fallback so that it gets turned on for sure").
-- Back on: Monday 4 Jan 2027, 07:00 UTC (08:00 in Croatia). The one-off timer does it; the hourly check does it if the timer missed.
-- Both call the same function, which may run any number of times. Six hours later it tells the phones whether owners are being
-- read again, and removes both timers.
create or replace function private.owner_reader_resume() returns text language plpgsql security definer set search_path = '' as $$
declare due constant timestamptz := '2027-01-04 07:00+00'; job bigint; is_on boolean; since timestamptz; n int;
begin
  if now() < due then return 'not yet'; end if;
  select jobid, active into job, is_on from cron.job where jobname = 'walk-owners-5min';
  if job is null then
    perform private.notify_add('owner-reader:missing', 'court', '⚠️ The owner reader has no timer', 'It could not be switched back on. Ask Claude to look at it.', '⚠️ Čitač vlasnika nema raspored', 'Nije ponovno uključen.', '/#/today');
    return 'missing';
  end if;
  if not is_on then
    perform cron.alter_job(job, active := true);
    insert into private.notify_state values ('owner_reader_on', now()::text) on conflict (key) do update set value = excluded.value;
    perform private.notify_add('owner-reader:on', 'court', '▶️ The owner reader is back on', 'In about six hours you hear whether the land registry lets it read.', '▶️ Čitač vlasnika ponovno radi', 'Za oko šest sati stiže obavijest čita li.', '/#/today');
    return 'switched on';
  end if;
  since := coalesce((select value::timestamptz from private.notify_state where key = 'owner_reader_on'), due);
  if now() < since + interval '6 hours' then return 'on, waiting'; end if;
  select count(*) into n from public.owner_scan where status = 'done' and updated_at >= since;
  perform private.notify_add('owner-reader:result', 'court', case when n > 0 then '✅ Owners are being read again' else '⚠️ The land registry still refuses the app' end,
    case when n > 0 then n || ' parcels read since it was switched on.' else 'The reader is on but gets nothing. Ask Claude what to do.' end,
    case when n > 0 then '✅ Vlasnici se ponovno čitaju' else '⚠️ Zemljišna knjiga i dalje odbija aplikaciju' end, case when n > 0 then 'Pročitano čestica: ' || n else 'Čitač je uključen, ali ne dobiva podatke.' end, '/#/today');
  perform cron.unschedule(j.jobid) from cron.job j where j.jobname in ('owner-reader-on', 'owner-reader-on-check');
  return 'done';
end $$;
revoke execute on function private.owner_reader_resume() from public, anon, authenticated;
select cron.schedule('owner-reader-on', '0 7 4 1 *', 'select private.owner_reader_resume()');
select cron.schedule('owner-reader-on-check', '12 * * * *', 'select private.owner_reader_resume()');
select cron.alter_job(jobid, active := false) from cron.job where jobname = 'walk-owners-5min';
