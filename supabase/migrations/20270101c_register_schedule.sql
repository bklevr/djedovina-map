-- Djedovina · starts the land registry reader, 06:15 and 15:15 in winter, an hour later in summer. Run only after the function register-watch is deployed.
select cron.schedule('register-watch-twice-daily', '15 5,14 * * *', 'select private.register_run()');
