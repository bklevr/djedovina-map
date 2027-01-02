# Djedovina · Karta

Land research map for the Split area. App: https://app.djedovina.com/ · public page: https://djedovina.com/ · [Open Items](https://claude.ai/artifact/UU8q2ez2sgopfdDNPgv2e2) (private)

Every commit to `main` is built and published by Cloudflare Workers Builds (`npm run build`, then `wrangler deploy`).

| File | What it holds |
|---|---|
| `worker.js`, `wrangler.jsonc` | addresses, security headers, files that are never served |
| `build.mjs` | copies the two browser libraries into `vendor/` and stops if a hash differs; puts each script's fingerprint in `index.html`, so live `index.html` differs from this one |
| `index.html` | screens and styles |
| `app-1.js` | client configuration, map, parcel loading (unchanged since v19) |
| `app-plus.js` | email sign-in, safe button handler, buildable overlay |
| `app-2.js` to `app-5.js` | parcels and Operations, People and Activity, Research and search, Contacts |
| `app-ux.js` | messages, shareable addresses, table sort and export, data use, expired sign-ins |
| `app-signin.js` | register, log in, reset the password, the Team list in Settings |
| `app-today.js` | Today: next steps, deadlines, changes, data health |
| `app-sites.js` | Sites: join parcels, check them, work out the land price; a site with a building stage is coloured on the map and found in Filters |
| `theme.css`, `app-shell.js` | the look: light and dark colours, icons, the menu, the phone bottom bar; both load last |
| `app-lang.js` | English or Croatian: the phrase list, page notes and guide in Croatian; loads first |
| `app-notify.js`, `sw.js` | Notifications on a phone or computer: the panel in the bell, and the background receiver |
| `app-listings.js`, `app-listings.css` | For sale & rent: advertised homes and land as photos, a table and map pins |
| `listings.json` | the adverts, a snapshot with its read date inside; replaced whole at each refresh |
| `office.html`, `office.js` | Temelj Office: an agency's own clients, homes, calls and plot notes. Agency people are in `agency_person`, never in `app_user` |
| `learn.html`, `learn.js` | briefings and guides: read, tick, comment, decide, check, finish. The text is in the database, never here |
| `door.js`, `door.css` | sign-in, language and look shared by those two |
| `tests/` | access test of the agency and briefing tables (`node tests/agencies-and-learning.test.mjs`, needs `@electric-sql/pglite`) |
| `landing/` | the public page in nine languages |
| `supabase/` | database migrations, the `crm` function and `notify`, which sends the notifications |

**Notifications.** `private.notify_collect()` finds what is new, every five minutes, and `notify` sends it. An event is added by calling `private.notify_add` with a fixed reference, so it is sent once. `private.notify_watchdog()` puts a line in the bell when the timetable or the sender stands still.

**Two registers, two numberings.** The harvest reads the cadastre: each number is a possession sheet (posjedovni list), shown as "Sheet 913". Land-registry folios (zk. uložak) typed from an extract are stored as `ZK 905` and shown as "Folio 905". Never look one up as the other.

No keys, contact details or financial plans belong in this repository.
