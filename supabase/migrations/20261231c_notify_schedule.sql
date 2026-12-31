-- Djedovina · starts the notifications. Run only after the function notify is deployed.
select cron.schedule('notify-5min', '*/5 * * * *', 'select private.notify_run()');
select cron.schedule('notify-watchdog-hourly', '42 * * * *', 'select private.notify_watchdog()');
