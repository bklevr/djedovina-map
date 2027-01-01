/* Djedovina · Karta — shared behaviour, loaded after app-5.js.
   Messages, links you can share, sortable and exportable tables, lighter data use, expired sign-ins. */

/* ---------- messages instead of browser pop-ups ---------- */
function toast(msg, kind) {
  const box = document.getElementById("toasts");
  const t = document.createElement("div");
  const bad = kind === "bad" || /fail|could not|error|too many|no parcels/i.test(msg);
  t.className = "toast" + (bad ? " bad" : "");
  t.setAttribute("role", bad ? "alert" : "status");
  t.textContent = msg;
  const x = document.createElement("button");
  x.textContent = "✕"; x.title = "Dismiss"; x.onclick = () => t.remove();
  t.appendChild(x); box.appendChild(t);
  setTimeout(() => t.remove(), bad ? 12000 : 5000);
}
window.alert = m => toast(String(m));

/* ---------- data service: retry reads, recover an expired sign-in ---------- */
const READS = new Set(["status", "notices", "pins", "ops", "notice_pins", "parcels", "parcel_dots", "zones", "hot_folios", "families", "people",
  "person_holdings", "match_queue", "changes", "folio_lookup", "folio_history", "watch_list", "conflicts", "worklist", "ledger", "heirs", "docs", "suggest", "addr", "parcel_at", "alerts"]);
const apiV20 = api;
let zonesGeo = null, signedOutShown = false;
api = async function (qs, key, signal) {
  const what = new URLSearchParams(qs).get("what");
  const tries = READS.has(what) ? 3 : 1; // a write is never sent twice
  for (let i = 1; ; i++) {
    try {
      const d = await apiV20(qs, key, signal);
      if (what === "zones" && d && d.type === "FeatureCollection") { zonesGeo = d; setTimeout(applyFilters, 0); }
      return d;
    } catch (e) {
      if (e.name === "AbortError") throw e; // stopped on purpose
      if (e.message === "unauthorized") {
        if (booted) await signInEnded();
        throw e;
      }
      if (i >= tries || /server 4/.test(e.message)) throw e;
      await new Promise(r => setTimeout(r, 400 * i * i));
    }
  }
};
async function signInEnded() {
  if (signedOutShown) return;
  signedOutShown = true;
  gate.style.display = "flex";
  keyErr.textContent = "Your sign-in has ended. Request a new link to carry on.";
}
const bootV20 = boot;
boot = async function (...a) { signedOutShown = false; return bootV20.apply(this, a); };

/* ---------- lighter data use ----------
   The zoomed-out dots are one large download. They are kept for 12 hours on this device and fetched
   again only when that has passed, a prospect or stage has changed, or Refresh is pressed. */
const DOT_TTL = 12 * 3600e3, DOT_STORE = "djedovina-dots";
let dotsRaw = null, dotsMeta = null, dotsForce = false;
const dotsSig = () => opsData.map(o => o.id + ":" + o.stage).sort().join(",");
const loadDotsV20 = loadDots;
async function dotsFetch() {
  const sig = dotsSig(), fresh = m => m && m.sig === sig && Date.now() - m.at < DOT_TTL;
  if (!dotsForce) {
    if (dotsRaw && fresh(dotsMeta)) return dotsRaw;
    try {
      const hit = await (await caches.open(DOT_STORE)).match("/dots");
      if (hit) { const c = await hit.json(); if (fresh(c.meta)) { dotsMeta = c.meta; return (dotsRaw = c.d); } }
    } catch (e) { /* no storage on this device */ }
  }
  dotsForce = false;
  const d = await apiForDots();
  dotsRaw = d; dotsMeta = { at: Date.now(), sig };
  try { await (await caches.open(DOT_STORE)).put("/dots", new Response(JSON.stringify({ meta: dotsMeta, d }))); } catch (e) {}
  return d;
}
let apiForDots = () => api("what=parcel_dots", KEY);
let dotsShown = null, dotsWait = false;
loadDots = async function () {
  if (map && map.getZoom() >= POLY_ZOOM) { dotsWait = true; return; } // not visible here: fetched when zooming out
  dotsWait = false;
  try {
    const d = await dotsFetch();
    if (d === dotsShown && map.getSource("dotsrc")) return;
    const real = api;
    // hand the kept copy to the original drawing code
    api = async (qs, key, signal) => qs === "what=parcel_dots" ? d : real(qs, key, signal);
    const p = loadDotsV20(); api = real; await p;
    dotsShown = d;
  } catch (e) { /* the overview is best-effort */ }
};
document.getElementById("refreshBtn").onclick = async () => { dotsForce = true; todayAt = 0; await loadData(); toast("Up to date ✓"); };
document.getElementById("lockBtn").addEventListener("click", () => {
  try { caches.delete(DOT_STORE); } catch (e) {}
  try { for (const k of Object.keys(localStorage)) if (k.startsWith("dj-")) localStorage.removeItem(k); } catch (e) {}
});
// Moving inside an area that is already loaded does not download it again.
addEventListener("dj-moved", () => { if (dotsWait && map.getZoom() < POLY_ZOOM) loadDots(); });
let vpLoaded = null;
const loadViewportV20 = loadViewportParcels;
loadViewportParcels = async function () {
  if (!map || map.getZoom() < POLY_ZOOM) return;
  const b = map.getBounds();
  if (lastVpKey && vpLoaded && vpLoaded.key === lastVpKey && (vpLoaded.n < 1000 || map.getZoom() - vpLoaded.z < 0.7) &&
      b.getWest() >= vpLoaded.box[0] && b.getSouth() >= vpLoaded.box[1] && b.getEast() <= vpLoaded.box[2] && b.getNorth() <= vpLoaded.box[3]) return;
  const z = map.getZoom();
  await loadViewportV20();
  // records without a buildable status are judged against the zones: fetch those once per area
  if (lastVpKey && allParcels.features.length && !allParcels.features.some(f => f.properties.buildable_status ?? f.properties.buildable)) {
    const [w, s, e, n] = lastVpKey.split(",");
    api(`what=zones&minlon=${w}&minlat=${s}&maxlon=${e}&maxlat=${n}`).catch(() => {});
  }
  if (lastVpKey) vpLoaded = { key: lastVpKey, box: lastVpKey.split(",").map(Number), z, n: allParcels.features.length };
};
buildKoOptions = function () {
  const cur = fVal("fKo"), kos = koNames.length ? koNames.slice() : [...new Set(allParcels.features.map(f => f.properties.ko).filter(Boolean))].sort();
  if (cur && !kos.includes(cur)) kos.push(cur);
  document.getElementById("fKo").innerHTML = `<option value="">All</option>` + kos.map(k => `<option ${k === cur ? "selected" : ""}>${esc(k)}</option>`).join("");
};
const loadAlertsV20 = loadAlerts;
loadAlerts = async function () { if (document.hidden) return; return loadAlertsV20(); };
document.addEventListener("visibilitychange", () => { if (!document.hidden && booted) loadAlerts(); });

/* ---------- buildable status on every parcel ---------- */
function inRing(x, y, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function inGeom(x, y, g) {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  return polys.some(p => inRing(x, y, p[0]) && !p.slice(1).some(h => inRing(x, y, h)));
}
const outerRings = g => !g ? [] : g.type === "Polygon" ? [g.coordinates[0]] : g.type === "MultiPolygon" ? g.coordinates.map(p => p[0]) : [];
function buildableOf(f) {
  const p = f.properties, v = p.buildable_status ?? p.buildable;
  if (v === "inside" || v === "partial" || v === "outside") return v;
  if (!zonesGeo || !f.geometry) return null;
  // not in the record: judge by the parcel's corners against the zones on screen
  const pts = outerRings(f.geometry).flatMap(r => r.slice(0, -1));
  if (!pts.length) return null;
  const n = pts.filter(([x, y]) => zonesGeo.features.some(z => z.geometry && inGeom(x, y, z.geometry))).length;
  return n === pts.length ? "inside" : n ? "partial" : "outside";
}
const BUILD_LABEL = { inside: "buildable", partial: "partly buildable", outside: "outside the buildable zone" };
const BUILD_COLOR = { inside: "var(--good)", partial: "var(--warn)", outside: "var(--ink2)" };

/* ---------- filters: buildable, remembered, counted ---------- */
const F_IDS = ["fKo", "fStage", "fOwn", "fZon", "fFrag", "fBuild", "fMin", "fMax", "fScore"];
const fVal = id => document.getElementById(id).value;
const applyFiltersV20 = applyFilters;
for (const id of ["fKo", "fStage", "fOwn", "fZon", "fFrag"]) document.getElementById(id).removeEventListener("change", applyFiltersV20);
applyFilters = function () {
  const on = F_IDS.filter(id => fVal(id) !== "").length;
  const fb = document.getElementById("filtersBtn");
  fb.textContent = on ? `Filters (${on})` : "Filters"; fb.classList.toggle("has", !!on);
  try { localStorage.setItem("dj-filters", JSON.stringify(Object.fromEntries(F_IDS.map(id => [id, fVal(id)])))); } catch (e) {}
  if (!map || !map.getSource("parcels")) return;
  for (const f of allParcels.features) { const s = buildableOf(f); if (s) f.properties.buildable_status = s; }
  const want = fVal("fBuild"), all = allParcels;
  if (want) allParcels = { type: "FeatureCollection", features: all.features.filter(f => want === "in" ? f.properties.buildable_status === "inside" : want === "some" ? ["inside", "partial"].includes(f.properties.buildable_status) : f.properties.buildable_status === "outside") };
  const shown = allParcels.features.length;
  try { applyFiltersV20(); } finally { allParcels = all; }
  const c = document.getElementById("fcount");
  if (want && c.textContent === `${shown} parcels`) c.textContent = `${shown} of ${all.features.length} parcels`;
  if (map.getZoom() < POLY_ZOOM) c.textContent = on ? "zoom in to see the filtered parcels" : "";
};
for (const id of ["fKo", "fStage", "fOwn", "fZon", "fFrag", "fBuild"]) document.getElementById(id).addEventListener("change", () => applyFilters());
document.getElementById("fClear").addEventListener("click", () => { document.getElementById("fBuild").value = ""; applyFilters(); });
try {
  const s = JSON.parse(localStorage.getItem("dj-filters") || "{}");
  for (const id of F_IDS) if (s[id]) setKo(id, s[id]);
} catch (e) {}

/* ---------- views: Today and Sites, addresses you can share, Back button ---------- */
const VIEW_TITLE = { today: "Today", map: "Map", sites: "Sites", research: "Research", people: "People", contacts: "Contacts", activity: "Activity", ops: "Operations", sales: "Sales", help: "Features" };
let routing = false;
function route(path, title) {
  document.title = (title ? title + " — " : "") + "Djedovina";
  if (!routing && location.hash !== "#/" + path) history.pushState(null, "", "#/" + path);
}
const setViewV20 = setView;
setView = function (v) {
  setViewV20(v);
  for (const n of ["today", "sites"]) document.getElementById(n + "View").classList.toggle("open", v === n);
  document.body.dataset.view = v;
  if (v !== "map") { document.getElementById("filters").classList.remove("open"); document.getElementById("filtersBtn").classList.remove("on"); }
  route(v, VIEW_TITLE[v]);
  if (v === "today") renderToday();
  if (v === "sites") renderSites();
  if (v === "map" && map) map.resize();
  vtabs.querySelector("button.on")?.scrollIntoView({ block: "nearest", inline: "center" });
};
const openProspectV20 = window.openProspect;
window.openProspect = function (id) {
  for (const n of ["today", "sites"]) document.getElementById(n + "View").classList.remove("open");
  openProspectV20(id);
  document.body.dataset.view = "prospect";
  vtabs.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === "ops"));
  document.getElementById("legend").style.display = "none";
  const o = opsData.find(x => x.id === id);
  if (o) route("prospect/" + id, o.name);
};
const openFolioV20 = window.openFolio;
window.openFolio = function (id) { const r = routing; routing = true; openFolioV20(id); routing = r; route("folio/" + id, "Folio"); };
const djLocateV20 = window.djLocate;
window.djLocate = function (lat, lon) { const r = routing; routing = true; djLocateV20(lat, lon); routing = r; route(`at/${(+lat).toFixed(5)},${(+lon).toFixed(5)}`, "Map"); };
function goRoute() {
  const m = /^#\/([a-z]+)(?:\/(.+))?$/.exec(location.hash);
  routing = true;
  try {
    if (!m) setView("today");
    else if (m[1] === "prospect" && opsData.some(o => o.id === +m[2])) openProspect(+m[2]);
    else if (m[1] === "folio" && +m[2]) openFolio(+m[2]);
    else if (m[1] === "at") { const [a, b] = m[2].split(",").map(Number); if (isFinite(a) && isFinite(b)) djLocate(a, b); }
    else setView(VIEW_TITLE[m[1]] ? m[1] : "today");
  } finally { routing = false; }
}
addEventListener("popstate", () => { if (booted) goRoute(); });
window.copyLink = async function (path) {
  const url = location.origin + location.pathname + "#/" + path;
  try { await navigator.clipboard.writeText(url); toast("Link copied ✓"); } catch (e) { prompt("Copy this link:", url); }
};
let firstData = true;
const loadDataV20 = loadData;
loadData = async function () {
  await loadDataV20();
  const st = document.getElementById("stats").textContent;
  if (st.startsWith("load failed")) toast("Could not load the data — " + st.slice(13), "bad");
  if (firstData) { firstData = false; goRoute(); }
  else if (document.getElementById("todayView").classList.contains("open")) { todayAt = 0; renderToday(); }
};

/* ---------- every table: click a heading to sort, export to a spreadsheet ---------- */
function cellText(td) {
  const s = td.querySelector("select"); if (s) return s.selectedOptions[0]?.textContent.trim() || "";
  const i = td.querySelector("input:not([type=file])"); if (i) return i.value;
  return [...td.childNodes].map(n => n.nodeType === 3 ? n.textContent : n.nodeName === "BR" ? " " : n.nodeName === "BUTTON" ? "" : n.textContent).join("").replace(/[📍👁⚑⚖]/gu, "").replace(/\s+/g, " ").trim();
}
function sortKey(t) {
  const n = /^[−-]?[\d.,\s]+(?=\s*(%|€|m²|\/|$))/.exec(t.replace(/^(€|\+)\s*/, ""));
  if (n && /\d/.test(n[0])) return parseFloat(n[0].replace(/[\s,]/g, "").replace("−", "-"));
  return t === "" || t === "—" ? null : t.toLowerCase();
}
function sortTable(table, col, th) {
  const body = table.tBodies[0], dir = th.dataset.dir === "up" ? -1 : 1;
  body.querySelectorAll("tr.phold").forEach(r => r.remove());
  const rows = [...body.rows].map(r => [sortKey(cellText(r.cells[col])), r]);
  rows.sort(([a], [b]) => a === null ? (b === null ? 0 : 1) : b === null ? -1 :
    typeof a === typeof b ? (typeof a === "number" ? a - b : a.localeCompare(b, "hr")) * dir : (typeof a === "number" ? -1 : 1));
  rows.forEach(([, r]) => body.appendChild(r));
  table.querySelectorAll("thead th").forEach(h => { delete h.dataset.dir; h.removeAttribute("aria-sort"); });
  th.dataset.dir = dir === 1 ? "up" : "down"; th.setAttribute("aria-sort", dir === 1 ? "ascending" : "descending");
}
function saveCsv(name, rows) {
  // A leading = + - @ would be run as a formula by a spreadsheet: keep it as text.
  const q = v => { v = String(v ?? ""); if (/^[=+@\t]/.test(v) || (/^-/.test(v) && isNaN(v))) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map(r => r.map(q).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  a.download = `djedovina-${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function dressTable(table) {
  if (table.dataset.dressed || !table.tHead || !table.tBodies[0]) return;
  table.dataset.dressed = "1";
  [...table.tHead.rows[0].cells].forEach((th, i) => {
    if (!th.textContent.trim()) return;
    th.tabIndex = 0; th.classList.add("sortable"); th.title = "Sort";
    th.onclick = () => sortTable(table, i, th);
    th.onkeydown = e => { if (e.key === "Enter") sortTable(table, i, th); };
  });
  if (table.tBodies[0].rows.length < 2) return;
  const bar = document.createElement("div"); bar.className = "tblbar";
  const b = document.createElement("button"); b.textContent = "⭳ Export"; b.title = "Save these rows as a spreadsheet file (CSV)";
  b.onclick = () => {
    const keep = [...table.tHead.rows[0].cells].map((c, i) => c.textContent.trim() ? i : -1).filter(i => i >= 0);
    saveCsv(document.body.dataset.view || "table", [keep.map(i => table.tHead.rows[0].cells[i].textContent.trim()),
      ...[...table.tBodies[0].rows].filter(r => !r.classList.contains("phold")).map(r => keep.map(i => cellText(r.cells[i])))]);
  };
  bar.appendChild(b); (table.closest(".tblwrap") || table).before(bar);
}
function dress(root) {
  root.querySelectorAll("table").forEach(dressTable);
  root.querySelectorAll("[data-click]:not(button):not([tabindex])").forEach(el => { el.tabIndex = 0; el.setAttribute("role", "button"); });
}
new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { dress(n.parentElement || n); break; } })
  .observe(document.querySelector("main"), { childList: true, subtree: true });
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && e.target.matches?.("[data-click][role=button]")) { e.preventDefault(); e.target.click(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || gate.style.display !== "none") return;
  if (e.key === "/") { e.preventDefault(); sIn.focus(); }
  const n = +e.key, tabs = vtabs.querySelectorAll("button");
  if (n >= 1 && n <= tabs.length) setView(tabs[n - 1].dataset.v);
});

/* ---------- owner lines: do the shares add up? ---------- */
function shareOf(t) {
  t = String(t || "").trim();
  let m = /^(\d+)\s*\/\s*(\d+)$/.exec(t); if (m) return +m[2] ? m[1] / m[2] : null;
  m = /^(\d+(?:[.,]\d+)?)\s*%$/.exec(t); if (m) return parseFloat(m[1].replace(",", ".")) / 100;
  return t === "1" ? 1 : null;
}
function shareCheck(text) {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  if (!lines.length) return "";
  let sum = 0; const bad = [];
  lines.forEach((l, i) => { const s = shareOf(l.split("|")[1]); if (s == null) bad.push(i + 1); else sum += s; });
  const pct = Math.round(sum * 10000) / 100;
  const head = `${lines.length} owner${lines.length > 1 ? "s" : ""} · shares add up to ${pct}%`;
  if (bad.length) return `<span style="color:var(--warn)">${head} · no readable share on line ${bad.slice(0, 6).join(", ")}</span>`;
  if (Math.abs(sum - 1) < 0.0005) return `<span style="color:var(--good)">${head} ✓</span>`;
  return `<span style="color:${sum > 1 ? "var(--crit)" : "var(--warn)"}">${head} · ${sum > 1 ? "more than the whole — check a line" : `${Math.round((100 - pct) * 100) / 100}% still missing`}</span>`;
}
document.getElementById("researchBody").addEventListener("input", e => {
  if (!/^wo-/.test(e.target.id)) return;
  let s = e.target.nextElementSibling;
  if (!s || !s.classList.contains("sharesum")) { s = document.createElement("div"); s.className = "sharesum"; e.target.after(s); }
  s.innerHTML = shareCheck(e.target.value);
});

/* ---------- legend folds away ---------- */
const legendEl = document.getElementById("legend"), legendBtn = document.getElementById("legendBtn");
function setLegend(open) { legendEl.classList.toggle("shut", !open); legendBtn.textContent = open ? "Legend ▾" : "Legend ▸"; legendBtn.setAttribute("aria-expanded", String(open)); }
legendBtn.onclick = () => { const o = legendEl.classList.contains("shut"); setLegend(o); try { localStorage.setItem("dj-legend", o ? "1" : "0"); } catch (e) {} };
{ let v = null; try { v = localStorage.getItem("dj-legend"); } catch (e) {} setLegend(v ? v === "1" : !matchMedia("(max-width:900px)").matches); }

for (const f of ["crmVaultOpen", "copyLink", "siteToggle", "siteOnly", "siteLoad", "siteForget", "siteAddAll", "todayGo", "opsPick", "noticeMap"]) ACT_FNS.add(f);
