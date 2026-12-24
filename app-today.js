/* Djedovina · Karta — Today: what needs doing, what changed, and whether the data is healthy. */
let todayAt = 0, todayData = null;
const TODAY_TTL = 5 * 60e3;
// calendar days in Croatia: 0 is today, -1 is yesterday
const zagrebDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Zagreb" });
const dueIn = d => d ? Math.round((Date.parse(String(d).slice(0, 10)) - Date.parse(zagrebDay())) / 864e5) : null;
const dayWord = n => n < 0 ? `${-n} day${n === -1 ? "" : "s"} overdue` : n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
const plural = (n, one, many) => `${fmtN(n)} ${n === 1 ? one : many || one + "s"}`;
async function todayLoad(part) {
  if (todayData && Date.now() - todayAt < TODAY_TTL) return todayData;
  const week = new Date(Date.now() - 7 * 864e5).toISOString();
  const want = {
    status: api("what=status", KEY), notices: api("what=notices", KEY), npins: api("what=notice_pins", KEY),
    hot: api("what=hot_folios&ko=&limit=8", KEY), changes: api(`what=changes&ko=&since=${encodeURIComponent(week)}&watched=0&limit=12`, KEY),
    review: api("what=match_queue&limit=100", KEY), conflicts: api("what=conflicts&limit=200", KEY),
    steps: crm("what=interactions&q=&since=&open=1&limit=50")
  };
  const d = { err: {} };
  // cards fill in as each answer arrives; undefined = still on its way, null = failed
  await Promise.all(Object.entries(want).map(([n, p]) => p.then(v => { d[n] = v; }, e => { d[n] = null; d.err[n] = e.message; }).then(() => part(d))));
  todayAt = Date.now();
  return (todayData = d);
}
const LAST_STAGE = 14;
const PROSPECT_CHECKS = {
  nostep: { test: o => o.stage < LAST_STAGE && !o.open_tasks, text: n => `${plural(n, "prospect")} with no next step` },
  overdue: { test: o => o.next_due && dueIn(o.next_due) < 0, text: n => `${plural(n, "prospect")} with an overdue task` },
  noparcel: { test: o => !(o.parcels || []).length, text: n => `${plural(n, "prospect")} saved as a pin with no parcel linked` },
  noowners: { test: o => !!(o.parcels || []).length && !(o.owners_count > 0), text: n => `${plural(n, "prospect")} with no owner on file` },
  nooffer: { test: o => o.stage >= 9 && o.stage < LAST_STAGE && (!o.market_eur_m2 || !o.offer_eur), text: n => `${plural(n, "deal")} without a market rate or an offer` }
};
function healthRows(d) {
  const rows = [], add = (ok, text, action, label) => rows.push({ ok, text, action, label });
  const s = d.status || {};
  if (s.owners_total) {
    const pct = Math.floor(1000 * (s.owners_done || 0) / s.owners_total) / 10;
    add(pct >= 99.9, `Owner reading: ${fmtN(s.owners_done)} of ${fmtN(s.owners_total)} parcels (${pct}%)`);
  }
  if (s.tiles_total) add((s.tiles_done || 0) >= s.tiles_total, `Map harvest: ${fmtN(s.tiles_done)} of ${fmtN(s.tiles_total)} tiles`);
  for (const [k, c] of Object.entries(PROSPECT_CHECKS)) {
    const n = opsData.filter(c.test).length;
    add(!n, n ? c.text(n) : c.text(0).replace(/^0/, "No"), n ? `opsPick('${k}')` : "", "Show");
  }
  if (d.review) add(!d.review.length, d.review.length ? `${d.review.length >= 100 ? "100 or more" : d.review.length} owner line${d.review.length === 1 ? "" : "s"} waiting to be matched to a person` : "Every owner line is matched to a person", d.review.length ? "todayGo('people', 'review')" : "", "Review");
  if (d.conflicts) add(!d.conflicts.length, d.conflicts.length ? `${plural(d.conflicts.length, "place")} where the cadastre and land registry disagree` : "No cadastre and land registry disagreements", d.conflicts.length ? "todayGo('activity', 'conflicts')" : "", "Open");
  if (d.notices) {
    const old = d.notices.filter(n => n.expires_at && dueIn(n.expires_at) < 0).length;
    if (old) add(false, `${plural(old, "court notice")} past the deadline still listed`);
    const un = d.notices.filter(n => !n.matched_parcel).length;
    add(!un, un ? `${plural(un, "court notice")} not matched to a parcel on the map` : "Every court notice is on the map");
  }
  if (d.steps !== undefined) add(!d.err.steps, d.err.steps === "not deployed" ? "Contacts and Ask are not switched on yet (board item 14)" : d.err.steps ? "Contacts service did not answer" : "Contacts and Ask are running");
  const failed = Object.keys(d.err).filter(k => k !== "steps");
  if (failed.length) add(false, `Some data did not load: ${failed.join(", ")}`);
  return rows.sort((a, b) => a.ok - b.ok);
}
window.todayGo = function (view, mode) {
  if (view === "people") { pplMode = mode; document.querySelectorAll("#pplTabs button").forEach(x => x.classList.toggle("on", x.dataset.m === mode)); }
  if (view === "activity") { actMode = mode; actUnit = null; document.querySelectorAll("#actTabs button").forEach(x => x.classList.toggle("on", x.dataset.m === mode)); }
  setView(view);
};
window.opsPick = function (k) { opsCheck = k; opsGroup = ""; setView("ops"); };
window.noticeMap = function (caseNo) {
  const p = (todayData?.npins || []).find(n => n.case_no === caseNo);
  if (p) djLocate(p.lat, p.lon);
};
function todayHtml(d) {
  const s = d.status || {};
  const kpi = (n, label, act) => `<${act ? `button data-click="${act}"` : "div"} class="kpi"><b>${n}</b><span>${label}</span></${act ? "button" : "div"}>`;
  const todo = [
    ...opsData.filter(o => o.next_due).map(o => ({ in: dueIn(o.next_due), html: `<b class="loc" data-click="openProspect(${o.id})">${esc(o.name)}</b> <span class="muted">${plural(o.open_tasks || 1, "open task")}</span>` })),
    ...(d.steps || []).filter(i => i.next_step && !i.next_step_done).map(i => ({ in: i.next_step_due ? dueIn(i.next_step_due) : null, html: `<b class="loc" data-click="crmOpenInteraction(${i.id})">${esc(i.next_step)}</b> <span class="muted">${esc(i.title)}</span>` }))
  ].sort((a, b) => (a.in ?? 1e9) - (b.in ?? 1e9));
  const due = (d.notices || []).map(n => ({ n, in: dueIn(n.expires_at) })).filter(x => x.in != null && x.in >= 0).sort((a, b) => (!!b.n.matched_parcel - !!a.n.matched_parcel) || a.in - b.in);
  const pins = new Set((d.npins || []).map(p => p.case_no));
  const when = n => n == null ? `<span class="due">no date</span>` : `<span class="due${n < 0 ? " bad" : n <= 7 ? " soon" : ""}">${dayWord(n)}</span>`;
  const wait = `<p class="muted">Loading…</p>`;
  const list = (items, empty, src) => src !== undefined && d[src] === undefined ? wait : items.length ? `<ul class="rows">${items.join("")}</ul>` : `<p class="muted">${empty}</p>`;
  const max = Math.max(1, ...STAGE_GROUPS.map(g => opsData.filter(g.test).length));
  const health = healthRows(d), todoN = health.filter(h => !h.ok).length;
  return `<div class="kpis">
      ${kpi(fmtN(s.parcels), "parcels on the map", "setView('map')")}
      ${kpi(fmtN(s.persons), "people in the registry", "todayGo('people', 'people')")}
      ${kpi(opsData.length, "prospects", "setView('ops')")}
      ${kpi(fmtN(s.changes_7d), "registry changes in 7 days", "todayGo('activity', 'timeline')")}
      ${kpi(d.notices ? d.notices.length : "—", "live court notices")}
    </div>
    <div class="tgrid">
      <section class="tcard"><h3>Next steps</h3>${list(todo.slice(0, 8).map(t => `<li>${when(t.in)}<div>${t.html}</div></li>`), "Nothing is scheduled. Open a prospect to plan its next step.")}</section>
      <section class="tcard"><h3>Court deadlines</h3>${d.err.notices ? `<p class="muted">Court notices did not load.</p>` : list(due.slice(0, 8).map(({ n, in: k }) => `<li>${when(k)}<div>${pins.has(n.case_no) ? `<b class="loc" data-click="noticeMap('${jsSafe(n.case_no)}')">${esc(n.case_no)}</b> <span class="chip" style="color:var(--sea)">on our map</span>` : `<b>${esc(n.case_no || "Notice")}</b>`}<br><span class="muted">${esc(n.title || "")}${n.ko_hint ? " · " + esc(n.ko_hint) : ""}</span></div></li>`), "No open deadlines.", "notices")}</section>
      <section class="tcard"><h3>Pipeline</h3>${opsData.length ? STAGE_GROUPS.map(g => { const n = opsData.filter(g.test).length; return `<div class="funnel"><span>${g.label}</span><i><u style="width:${100 * n / max}%;background:${g.color}"></u></i><b>${n}</b></div>`; }).join("") : `<p class="muted">No prospects yet. Add them from the map.</p>`}</section>
      <section class="tcard"><h3>Data health <span class="chip" style="color:${todoN ? "var(--warn)" : "var(--good)"}">${todoN ? todoN + " to look at" : "all good"}</span></h3><ul class="rows">${health.map(h => `<li><span class="mark ${h.ok ? "ok" : "no"}">${h.ok ? "✓" : "!"}</span><div>${h.text}${h.action ? ` <button class="mini" data-click="${h.action}">${h.label}</button>` : ""}</div></li>`).join("")}</ul></section>
      <section class="tcard"><h3>Best sheets to work on</h3>${d.err.hot ? `<p class="muted">The ranking did not load.</p>` : list((d.hot || []).map(f => `<li><span class="due">${esc(f.score)}</span><div><b class="loc" data-click="openFolio(${f.lr_unit_id})">${esc(unitLabel(f.unit_no))}</b> <span class="muted">${esc(f.ko)} · ${fmtN(f.area)} m² · ${plural(f.holders, "holder")} · ${pctL(f.known)}% known</span></div></li>`), "The ranking fills in as sheets with two or more holders are read.", "hot")}</section>
      <section class="tcard"><h3>Changed this week</h3>${d.err.changes ? `<p class="muted">Changes did not load.</p>` : list((d.changes || []).slice(0, 8).map(c => `<li><span class="due">${esc(fmtDay(c.at, false).slice(0, -5))}</span><div><b class="loc" data-click="openFolio(${c.lr_unit_id})">${esc(unitLabel(c.unit_no))}</b> <span class="muted">${esc(c.ko)}</span><br>${esc(regText(c.summary))}</div></li>`), "No registry changes in the last 7 days.", "changes")}</section>
    </div>`;
}
async function renderToday() {
  const el = document.getElementById("todayBody");
  document.getElementById("todayDate").textContent = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Zagreb" });
  let t = null;
  const part = d => { if (todayData) return; clearTimeout(t); t = setTimeout(() => { el.innerHTML = todayHtml(d); }, 60); };
  if (todayData) el.innerHTML = todayHtml(todayData); else part({ err: {} });
  const d = await todayLoad(part);
  clearTimeout(t); el.innerHTML = todayHtml(d);
}
