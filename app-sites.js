/* Djedovina · Karta — Sites: join neighbouring parcels into one building site and test the numbers.
   Pick parcels on the map; the tray shows whether they touch, how much is buildable, and what the
   land can be worth. Drafts are shared with the team, with a copy on this device; without an account
   (team key only) or a connection they stay on this device until the next sign-in. */
let siteOn = false, site = [], siteName = "", siteStage = "", siteSavedAs = "";
const SITE_LS = "dj-sites", siteBtn = document.getElementById("siteBtn");
const siteStore = () => { try { return JSON.parse(localStorage.getItem(SITE_LS) || "{}"); } catch (e) { return {}; } };
const sitePut = o => { try { localStorage.setItem(SITE_LS, JSON.stringify(o)); drawBuildings(); return true; } catch (e) { return false; } };
const slim = f => ({ id: f.id, no: f.properties.parcel_no, ko: f.properties.ko || "", m2: +f.properties.area_m2 || 0, b: f.properties.buildable_status || buildableOf(f),
  owners: f.properties.owners_known ?? 0, prospect: f.properties.prospect && f.properties.prospect !== "null" ? f.properties.prospect : null, g: f.geometry });

/* ---------- buildings on the map ----------
   A saved site with a stage is a building: coloured on the map and found with Filters, Building stage.
   The stage and its dated history are kept inside the shared draft. */
const B_STAGES = { planned: ["Planned", "#9B7BD8"], permit: ["Permit applied for", "#F0C674"], presale: ["Pre-sale open", "#4FA8E0"], works: ["Under construction", "#E8763F"], finished: ["Finished", "#3F9B62"] };
const stageOf = d => B_STAGES[d?.stage] ? d.stage : "";
const stageOptions = now => `<option value="">Not a building</option>` + Object.entries(B_STAGES).map(([k, [l]]) => `<option value="${k}"${k === now ? " selected" : ""}>${l}</option>`).join("");
const stageLog = (was, stage) => { const log = Array.isArray(was?.log) ? was.log.slice(-49) : []; if (stageOf(was) !== stage) log.push({ at: new Date().toISOString(), stage, by: siteMail() }); return log; };
const bounds = ps => ps.map(p => boxOf(p.g)).reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]);
function buildings() {
  const want = document.getElementById("fBst").value;
  return want === "hide" ? [] : Object.entries(siteStore()).filter(([, d]) => stageOf(d) && d.parcels?.length && (!want || d.stage === want));
}
function drawBuildings() {
  if (typeof map === "undefined" || !map || !map.getLayer("parcel-fill")) return;
  const list = buildings(), F = (geometry, n, d) => ({ type: "Feature", geometry, properties: { n, c: B_STAGES[d.stage][1] } });
  const area = { type: "FeatureCollection", features: list.flatMap(([n, d]) => d.parcels.map(p => F(p.g, n, d))) };
  const dots = { type: "FeatureCollection", features: list.map(([n, d]) => { const b = bounds(d.parcels); return F({ type: "Point", coordinates: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] }, n, d); }) };
  if (map.getSource("blds")) { map.getSource("blds").setData(area); map.getSource("bdots").setData(dots); return; }
  map.addSource("blds", { type: "geojson", data: area }); map.addSource("bdots", { type: "geojson", data: dots });
  const before = map.getLayer("parcel-labels") ? "parcel-labels" : undefined;
  map.addLayer({ id: "bld-fill", type: "fill", source: "blds", paint: { "fill-color": ["get", "c"], "fill-opacity": 0.55 } }, before);
  map.addLayer({ id: "bld-line", type: "line", source: "blds", paint: { "line-color": "#FFFFFF", "line-width": 2 } }, before);
  map.addLayer({ id: "bld-dot", type: "circle", source: "bdots", maxzoom: 15, paint: { "circle-radius": 9, "circle-color": ["get", "c"], "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 2.5 } });
  map.addLayer({ id: "bld-name", type: "symbol", source: "bdots", minzoom: 13, layout: { "text-field": ["get", "n"], "text-font": ["Open Sans Semibold"], "text-size": 13, "text-max-width": 11, "text-offset": ["step", ["zoom"], ["literal", [0, 1.6]], 15, ["literal", [0, 0]]] },
    paint: { "text-color": "#FFFFFF", "text-halo-color": "#141F26", "text-halo-width": 2 } });
  map.on("click", "bld-dot", e => { if (!siteOn && !drawMode) siteLoad(e.features[0].properties.n); });
  map.on("mouseenter", "bld-dot", () => { map.getCanvas().style.cursor = "pointer"; }); map.on("mouseleave", "bld-dot", () => { map.getCanvas().style.cursor = ""; });
}
document.getElementById("fBst").addEventListener("change", e => {
  applyFilters(); drawBuildings();
  const v = e.target.value, list = buildings(); if (!map || v === "hide") return;
  if (!list.length) return toast(v ? "No building at this stage yet" : "No building has a stage yet. Set it under Sites.");
  const b = bounds(list.flatMap(([, d]) => d.parcels)); map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 90, maxZoom: 17.5 });
});
const addMapLayersV26 = addMapLayers;
addMapLayers = function () { addMapLayersV26(); drawBuildings(); siteSync(); };
async function siteSetStage(name, stage) {
  const all = siteStore(), d = all[name]; if (!d) return;
  all[name] = { ...d, stage, log: stageLog(d, stage), at: new Date().toISOString() }; sitePut(all);
  const label = stage ? B_STAGES[stage][0] : "Not a building";
  if (!siteShared()) { siteDrawList(); return toast(`${name}: ${label} ✓`); }
  try { toast(await sitePush(name, all[name]) ? `${name}: ${label} ✓` : "Not saved: your colleague's version was kept"); }
  catch (e) { const now = siteStore(); now[name] = d; sitePut(now); toast("Could not save the stage: " + e.message, "bad"); }
  siteDrawList();
}
document.getElementById("sitesBody").addEventListener("change", e => { const s = e.target.closest("select[data-stage-of]"); if (s) siteSetStage(s.dataset.stageOf, s.value); });

/* ---------- do the parcels touch? (closer than one metre counts) ---------- */
const M_LAT = 111320, mx = lat => 111320 * Math.cos(lat * Math.PI / 180);
function segDist(p, a, b, k) {
  const x = (p[0] - a[0]) * k, y = (p[1] - a[1]) * M_LAT, dx = (b[0] - a[0]) * k, dy = (b[1] - a[1]) * M_LAT;
  const l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, (x * dx + y * dy) / l)) : 0;
  return Math.hypot(x - t * dx, y - t * dy);
}
function boxOf(g) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of outerRings(g)) for (const [x, y] of r) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
  return b;
}
function touches(g, h) {
  const a = boxOf(g), b = boxOf(h), pad = 0.00002;
  if (a[0] > b[2] + pad || b[0] > a[2] + pad || a[1] > b[3] + pad || b[1] > a[3] + pad) return false;
  const k = mx(a[1]);
  const near = (from, to) => outerRings(from).some(r => r.some(p => outerRings(to).some(q => q.some((c, i) => i && segDist(p, q[i - 1], c, k) < 1))));
  return near(g, h) || near(h, g);
}
function siteGroups(list) {
  const id = list.map((_, i) => i), root = i => id[i] === i ? i : (id[i] = root(id[i]));
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (root(i) !== root(j) && touches(list[i].g, list[j].g)) id[root(i)] = root(j);
  return new Set(list.map((_, i) => root(i))).size;
}
const siteNeighbours = () => site.length ? allParcels.features.filter(f => f.id != null && !site.some(s => s.id === f.id) && site.some(s => touches(s.g, f.geometry))).map(slim).sort((a, b) => b.m2 - a.m2) : [];

/* ---------- the sums ----------
   Same method as the Klis forecast sheet: tax inside the prices, costs before tax. */
const SITE_FIELDS = [
  ["Building", [["cover", "Plot the building may cover", "%", 20], ["floors", "Floors above ground", "", 4], ["common", "Stairs and shared areas", "%", 18], ["flats", "Flats", "", ""], ["storey", "Storey height", "m", 3]]],
  ["Sales (tax included)", [["price", "Flat price", "€/m²", ""], ["gar", "Garage spaces", "", ""], ["garP", "Garage space price", "€", ""], ["out", "Outside spaces", "", ""], ["outP", "Outside space price", "€", ""]]],
  ["Costs (before tax)", [["build", "Build cost", "€/m²", ""], ["garM2", "Garage floor per space", "m²", 30], ["garC", "Garage build cost", "€/m²", ""], ["permits", "Paper and permits", "€", ""], ["design", "Design and supervision", "%", 6], ["util", "Utility contribution", "€/m³", 15], ["cont", "Contingency", "%", 5], ["other", "Marketing and financing", "€", ""]]],
  ["Tax and target", [["vat", "Value added tax", "%", 25], ["transfer", "Tax on buying the land", "%", 3], ["ptax", "Profit tax", "%", 18], ["land", "Asking price for the land", "€", ""], ["target", "Profit you want, on cost", "%", 20]]]
];
function siteSums(area, v) {
  const n = k => +v[k] || 0, foot = area * n("cover") / 100, gfa = foot * n("floors"), sell = gfa * (1 - n("common") / 100);
  const garage = n("gar") * n("garM2"), parking = n("gar") * n("garP") + n("out") * n("outP"), gross = sell * n("price") + parking;
  const net = gross / (1 + n("vat") / 100), above = gfa * n("build"), below = garage * n("garC"), works = above + below;
  const fixed = n("permits") + works * (1 + n("design") / 100 + n("cont") / 100) + (gfa + garage) * n("storey") * n("util") + n("other");
  const t = 1 + n("transfer") / 100, land = n("land"), cost = fixed + land * t, before = net - cost;
  const tax = Math.max(0, before) * n("ptax") / 100, profit = before - tax, keep = 1 - n("ptax") / 100, m = n("target") / 100;
  return { foot, gfa, sell, gross, net, fixed, cost, before, tax, profit, margin: cost ? profit / cost : 0,
    even: sell ? (cost * (1 + n("vat") / 100) - parking) / sell : null,
    // the land price at which net profit is exactly the wanted share of total cost
    maxLand: (net * keep / (m + keep) - fixed) / t };
}

/* ---------- the tray ---------- */
let siteIn = {};
try { siteIn = JSON.parse(localStorage.getItem("dj-site-inputs") || "{}"); } catch (e) {}
const siteVal = k => siteIn[k] ?? SITE_FIELDS.flatMap(s => s[1]).find(f => f[0] === k)[3];
const siteVals = () => Object.fromEntries(SITE_FIELDS.flatMap(s => s[1]).map(f => [f[0], siteVal(f[0])]));
const siteArea = () => site.reduce((a, p) => a + p.m2, 0);
function drawSite() {
  if (!map || !map.getLayer("parcel-fill")) return;
  const geo = { type: "FeatureCollection", features: site.map(p => ({ type: "Feature", geometry: p.g, properties: {} })) };
  if (map.getSource("site")) map.getSource("site").setData(geo);
  else {
    map.addSource("site", { type: "geojson", data: geo });
    map.addLayer({ id: "site-fill", type: "fill", source: "site", paint: { "fill-color": "#D6845A", "fill-opacity": 0.45 } });
    map.addLayer({ id: "site-line", type: "line", source: "site", paint: { "line-color": "#E9E0C9", "line-width": 2.5 } });
  }
}
function siteChecks() {
  const out = [], groups = siteGroups(site), area = siteArea(), n = s => site.filter(p => p.b === s);
  out.push(groups === 1 ? [1, site.length > 1 ? "All parcels touch: one site" : "One parcel"] : [0, `${groups} separate groups: these parcels do not all touch`]);
  const un = site.filter(p => !p.b).length, inside = n("inside").reduce((a, p) => a + p.m2, 0);
  out.push(un ? [0, `Buildable status unknown for ${un} of ${site.length}`] : [n("outside").length || n("partial").length ? 0 : 1, `${Math.round(100 * inside / (area || 1))}% of the area is fully buildable${n("partial").length ? `, ${n("partial").length} partly` : ""}${n("outside").length ? `, ${n("outside").length} outside the zone` : ""}`]);
  const noOwner = site.filter(p => !p.owners).length;
  out.push(noOwner ? [0, `No owner on file for ${noOwner} of ${site.length}`] : [1, "Owners on file for every parcel"]);
  if (site.some(p => !p.m2)) out.push([0, "A parcel has no area on record, so the total is too low"]);
  const kos = [...new Set(site.map(p => p.ko))]; if (kos.length > 1) out.push([0, `Two municipalities: ${kos.join(", ")}`]);
  if (site.some(p => p.prospect)) out.push([0, `Already in Operations: ${[...new Set(site.map(p => p.prospect).filter(Boolean))].join(", ")}`]);
  if (site.some(p => /klis/i.test(p.ko)) && +siteVal("flats") >= 4) out.push([0, "Klis plan: buildings with 4 or more flats are allowed only in the zone Mezanovci. Confirm in writing"]);
  if (+siteVal("flats") && +siteVal("gar") + +siteVal("out") < 2 * +siteVal("flats")) out.push([0, `Parking: ${+siteVal("gar") + +siteVal("out")} spaces for ${siteVal("flats")} flats (the Klis plan asks for 2 each)`]);
  return out;
}
const eur = x => x == null || !isFinite(x) ? "—" : (x < 0 ? "−" : "") + "€" + Math.abs(Math.round(x)).toLocaleString("en-GB");
function sumsHtml() {
  const v = siteVals(), r = siteSums(siteArea(), v), need = [["price", "flat price"], ["build", "build cost"]].filter(([k]) => !+v[k]).map(x => x[1]);
  const row = (l, x, c) => `<div class="sum${c ? " " + c : ""}"><span>${l}</span><b>${x}</b></div>`;
  const size = row("Footprint", fmtN(r.foot) + " m²") + row("Built above ground", fmtN(r.gfa) + " m²") + row("Floor area to sell", fmtN(r.sell) + " m²") + (+v.flats ? row("Average flat", fmtN(r.sell / v.flats) + " m²") : "");
  if (need.length) return size + `<p class="muted" style="margin-top:8px">Enter the ${need.join(" and ")} to see profit and the most you can pay for the land.</p>`;
  const top = r.maxLand > 0 ? row(`Most you can pay for the land`, eur(r.maxLand), "big") + (siteArea() ? row("That is", eur(r.maxLand / siteArea()) + " per m²") : "") : `<p class="sumbad">Even free land does not reach ${+v.target}% profit with these numbers.</p>`;
  return top + (+v.land ? row("Net profit at the asking price", `${eur(r.profit)} (${Math.round(r.margin * 100)}% on cost)`, r.profit < 0 ? "bad" : "") + row("Flat price needed to break even", eur(r.even) + " per m²") : "") +
    row("Sales, tax included", eur(r.gross)) + row("Sales after tax", eur(r.net)) + row("Costs without land", eur(r.fixed)) + size;
}
function stageHistory() {
  const log = siteStore()[siteName]?.log || []; if (!log.length) return "";
  return `<h3>Stage history</h3><div class="siteparcels">${log.slice().reverse().map(l => `<div><b>${esc(B_STAGES[l.stage]?.[0] || "Not a building")}</b><span class="muted">${esc(String(l.at).slice(0, 10))}${l.by ? ` · <i data-asis style="font-style:normal">${esc(String(l.by).split("@")[0])}</i>` : ""}</span></div>`).join("")}</div>`;
}
function siteTray() {
  const el = document.getElementById("siteTray");
  el.classList.toggle("open", siteOn);
  if (!siteOn) return;
  const near = siteNeighbours().slice(0, 6);
  el.innerHTML = `<div class="trayhead"><h2>${site.length ? `${fmtN(siteArea())} m² <span class="muted">${plural(site.length, "parcel")}</span>` : "New site"}</h2><button id="siteClose" title="Close">✕</button></div>` +
    (!site.length ? `<p class="muted">Tap parcels on the map to join them into one site. Tap again to take one out.${map && map.getZoom() < POLY_ZOOM ? " <b>Zoom in first</b> until you see parcel boundaries." : ""}</p>` :
    `<ul class="rows">${siteChecks().map(([ok, t]) => `<li><span class="mark ${ok ? "ok" : "no"}">${ok ? "✓" : "!"}</span><div>${esc(t)}</div></li>`).join("")}</ul>
    <div class="siteparcels">${site.map(p => `<div><b>${esc(p.no)}</b> <span class="muted">${esc(p.ko)}</span><span>${fmtN(p.m2)} m²</span><button data-click="siteToggle(${p.id})" title="Take out">✕</button></div>`).join("")}</div>
    ${near.length ? `<h3>Next to it</h3><div class="siteparcels">${near.map(p => `<div><b>${esc(p.no)}</b> <span style="color:${BUILD_COLOR[p.b] || "var(--ink2)"}">${esc(BUILD_LABEL[p.b] || "")}</span><span>${fmtN(p.m2)} m²</span><button data-click="siteToggle(${p.id})" title="Add">＋</button></div>`).join("")}</div>` : ""}
    <h3>The numbers</h3><div id="siteSums">${sumsHtml()}</div>
    ${SITE_FIELDS.map(([t, fs], i) => `<details class="siteform"${i < 2 && !+siteVal("price") ? " open" : ""}><summary>${t}</summary>${fs.map(([k, l, u]) => `<label><span>${l}</span><input type="number" step="any" min="0" data-k="${k}" value="${esc(siteVal(k))}"><em>${u}</em></label>`).join("")}</details>`).join("")}
    ${stageHistory()}<p class="muted small">Starting values: Klis plan (20% cover, adopted 18 Sep 2025) and Croatian tax rates. Design, utility, contingency and garage figures are estimates: replace them with quotes. Not planning or tax advice.</p>
    <div class="trayfoot"><input id="siteNm" placeholder="Name this site" value="${esc(siteName)}"><label class="sitestage"><span>Building stage</span><select id="siteStg">${stageOptions(siteStage)}</select></label><button id="siteDraft">Save draft</button><button id="siteSave" class="add">Add to Operations</button></div>`);
  document.getElementById("siteClose").onclick = () => siteMode(false);
  if (!site.length) return;
  el.querySelectorAll("input[data-k]").forEach(i => i.oninput = () => {
    if (i.value === "") delete siteIn[i.dataset.k]; else siteIn[i.dataset.k] = +i.value;
    if (i.value === "" && SITE_FIELDS.flatMap(s => s[1]).find(f => f[0] === i.dataset.k)[3] !== "") siteIn[i.dataset.k] = 0;
    try { localStorage.setItem("dj-site-inputs", JSON.stringify(siteIn)); } catch (e) {}
    document.getElementById("siteSums").innerHTML = sumsHtml();
  });
  document.getElementById("siteNm").oninput = e => { siteName = e.target.value; };
  document.getElementById("siteStg").onchange = e => { siteStage = e.target.value; };
  document.getElementById("siteDraft").onclick = siteDraft;
  document.getElementById("siteSave").onclick = siteSave;
}
const siteSig = () => JSON.stringify([siteName, siteStage, site.map(p => p.id).sort()]);
const siteLabel = () => jsSafe(siteName).trim() || `Site ${site[0].ko} ${site.map(p => p.no).slice(0, 3).join(", ")}${site.length > 3 ? "…" : ""}`;
async function siteDraft() {
  const all = siteStore(), name = siteName = siteLabel(), was = all[name];
  all[name] = { at: new Date().toISOString(), parcels: site.slice(), inputs: siteVals(), rev: was?.rev, stage: siteStage, log: stageLog(was, siteStage) };
  const kept = sitePut(all); if (kept) siteSavedAs = siteSig(); siteTray();
  if (!siteShared()) return toast(kept ? `Draft "${name}" saved on this device ✓` : "Could not save the draft on this device");
  try { toast(await sitePush(name, all[name]) ? `Draft "${name}" saved for the team ✓` : "Not saved: your colleague's version was kept"); }
  catch (e) { toast(kept ? `No connection to the team list. "${name}" is saved on this device and will be shared later.` : "Could not save the draft: " + e.message, "bad"); }
}
/* ---------- the team's list ----------
   rev = the time stamp of the shared copy this device last saw; none = never shared yet. */
const siteShared = () => !!(SUPA && AUTH_TOKEN);
const siteMail = () => { try { return (localStorage.getItem(MAIL_LS) || "").toLowerCase(); } catch (e) { return ""; } };
function siteKeep(r) { const all = siteStore(), p = Array.isArray(r.body?.parcels) ? r.body.parcels.map(x => ({ ...x, id: +x.id, m2: +x.m2 || 0 })).filter(x => x.id && x.g?.coordinates) : []; all[r.name] = { at: r.updated_at, by: r.saved_by, rev: r.updated_at, parcels: p, inputs: r.body?.inputs || {}, stage: stageOf(r.body), log: Array.isArray(r.body?.log) ? r.body.log : [] }; sitePut(all); }
async function sitePush(name, d) {
  const T = () => SUPA.from("site_draft"), body = { parcels: d.parcels, inputs: d.inputs, stage: stageOf(d), log: d.log || [] }, cols = "name,body,saved_by,updated_at";
  const run = async q => { const { data, error } = await q; if (error) throw Object.assign(new Error(error.message), { code: error.code }); return data; };
  if (d.rev) { const r = await run(T().update({ body }).eq("name", name).eq("updated_at", d.rev).select(cols)); if (r.length) { siteKeep(r[0]); return true; } }
  try { siteKeep((await run(T().insert({ name, body }).select(cols)))[0]); return true; } catch (e) { if (e.code !== "23505") throw e; }
  const now = (await run(T().select(cols).eq("name", name)))[0]; if (!now) throw new Error("the draft was deleted meanwhile");
  if (now.saved_by !== siteMail() && !confirm(`${now.saved_by} saved another version of "${name}" meanwhile. Replace it with yours?`)) { siteKeep(now); return false; }
  const r = await run(T().update({ body }).eq("name", name).select(cols)); if (!r.length) throw new Error("the draft was deleted meanwhile");
  siteKeep(r[0]); return true;
}
let siteSyncing = false;
async function siteSync() {
  if (!siteShared() || siteSyncing) return;
  siteSyncing = true;
  try {
    const { data, error } = await SUPA.from("site_draft").select("name,body,saved_by,updated_at").limit(500); if (error) throw error;
    const names = new Set(data.map(r => r.name)), all = siteStore();
    for (const [n, d] of Object.entries(all)) if (d.rev && !names.has(n)) delete all[n]; // a colleague deleted it
    sitePut(all);
    for (const r of data) if (!all[r.name] || all[r.name].rev) siteKeep(r);
    for (const [n, d] of Object.entries(siteStore())) if (!d.rev && d.parcels?.length) { // made here before drafts were shared, or offline
      if (names.has(n)) { const o = siteStore(), k = `${n} (${d.at.slice(0, 10)})`; o[k] = d; delete o[n]; sitePut(o); siteKeep(data.find(r => r.name === n)); await sitePush(k, d); } else await sitePush(n, d);
    }
    siteDrawList();
  } catch (e) { /* the copies on this device stay in view */ } finally { siteSyncing = false; }
}
async function siteSave() {
  const btn = document.getElementById("siteSave"), label = siteLabel();
  btn.disabled = true; btn.textContent = "Saving…";
  try {
    const r = await fetch(`${ENDPOINT}?what=add_area`, { method: "POST", headers: authHeaders(Object.assign({ "content-type": "application/json" }, KEY ? { "x-team-key": KEY } : {})), body: JSON.stringify({ label, parcel_ids: site.map(p => p.id) }) });
    const d = await r.json(); if (!r.ok || d.error) throw new Error(d.error || "server " + r.status);
    workMark(); siteName = label; await siteDraft();
    toast(`"${label}" is in Operations with ${plural(d.parcels_linked ?? site.length, "parcel")} ✓`);
    siteMode(false); await loadData();
  } catch (e) { btn.disabled = false; btn.textContent = "Add to Operations"; toast("Could not save the site: " + e.message, "bad"); }
}
window.siteToggle = function (id) {
  const i = site.findIndex(p => p.id === id);
  if (i >= 0) site.splice(i, 1);
  else { const f = allParcels.features.find(f => f.id === id); if (!f) return; site.push(slim(f)); }
  drawSite(); siteTray();
};
window.siteOnly = function (id) { document.querySelectorAll(".maplibregl-popup").forEach(p => p.remove()); if (!siteOn) siteMode(true); if (!site.some(p => p.id === id)) siteToggle(id); };
function siteMode(on) {
  siteOn = on; siteBtn.classList.toggle("on", on); document.body.classList.toggle("siting", on);
  if (on) { if (drawMode) drawCleanup(); if (document.body.dataset.view !== "map") setView("map"); if (!zonesOn) setZones(true); }
  else { site = []; siteName = siteStage = siteSavedAs = ""; }
  drawSite(); siteTray();
  if (map) setTimeout(() => map.resize(), 50);
}
siteBtn.onclick = () => siteMode(!siteOn);
document.addEventListener("keydown", e => { if (e.key === "Escape" && siteOn && !/INPUT/.test(e.target.tagName)) siteMode(false); });
const openPopupV20 = openParcelPopup;
openParcelPopup = function (p, at) { if (siteOn) { siteToggle(p.__id); return; } openPopupV20(p, at);
  const own = Object.entries(siteStore()).find(([, d]) => stageOf(d) && d.parcels?.some(x => x.id === p.__id)), pop = [...document.querySelectorAll(".maplibregl-popup-content")].pop();
  if (own && pop) pop.insertAdjacentHTML("beforeend", `<div class="popact"><button data-click="siteLoad('${jsSafe(own[0])}')"><i class="bdot" style="background:${B_STAGES[own[1].stage][1]}"></i><span data-asis>${esc(own[0])}</span></button></div>`);
};

/* ---------- saved drafts ---------- */
window.siteLoad = function (name) {
  const d = siteStore()[name]; if (!d) return;
  siteMode(true); site = d.parcels.slice(); siteName = name; siteStage = stageOf(d); siteSavedAs = siteSig(); siteIn = Object.assign({}, d.inputs);
  for (const k of Object.keys(siteIn)) if (siteIn[k] === "") delete siteIn[k];
  const b = bounds(site);
  map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 80, maxZoom: 18 });
  drawSite(); siteTray();
};
window.siteForget = async function (name) {
  const all = siteStore(), team = siteShared() && all[name]?.rev;
  if (!confirm(team ? `Delete the draft "${name}" for the whole team?` : `Delete the draft "${name}" from this device?`)) return;
  if (team) { const { error } = await SUPA.from("site_draft").delete().eq("name", name); if (error) return toast("Could not delete the draft: " + error.message, "bad"); }
  delete all[name]; sitePut(all); siteDrawList();
};
function renderSites() { siteDrawList(); siteSync(); }
function siteDrawList() {
  const all = Object.entries(siteStore()).sort((a, b) => b[1].at.localeCompare(a[1].at)), el = document.getElementById("sitesBody");
  el.innerHTML = all.length ? `<div class="tblwrap"><table><thead><tr><th>Site</th><th>Building stage</th><th>Area</th><th>Parcels</th><th>Most to pay for land</th><th>Net profit at asking price</th><th>Saved by</th><th></th></tr></thead><tbody>` + all.map(([n, d]) => {
    const a = d.parcels.reduce((x, p) => x + p.m2, 0), r = siteSums(a, d.inputs), ready = +d.inputs.price && +d.inputs.build;
    return `<tr><td><b class="loc" data-click="siteLoad('${jsSafe(n)}')">${esc(n)}</b></td><td><i class="bdot" style="background:${stageOf(d) ? B_STAGES[d.stage][1] : "transparent"}"></i><select data-stage-of="${esc(n)}" aria-label="Building stage">${stageOptions(stageOf(d))}</select></td><td class="num">${fmtN(a)} m²</td><td class="num">${d.parcels.length}</td><td class="num">${ready ? (r.maxLand > 0 ? eur(r.maxLand) : "none") : "—"}</td><td class="num">${ready && +d.inputs.land ? eur(r.profit) : "—"}</td><td class="muted">${d.by ? `<span data-asis>${esc(d.by.split("@")[0])}</span> · ` : ""}${esc(d.at.slice(0, 10))}</td><td><button class="mini" data-click="siteForget('${jsSafe(n)}')">Delete</button></td></tr>`;
  }).join("") + `</tbody></table></div>` : `<div class="empty">No sites yet. Press <b>New site</b>, then tap neighbouring parcels on the map.</div>`;
}
document.getElementById("siteNew").onclick = () => {
  // a new site starts empty; plots picked but not saved are only dropped after asking
  if (site.length && siteSig() !== siteSavedAs && !confirm("The plots you picked are not saved. Start a new site without them?")) return setView("map");
  siteMode(false); setView("map"); siteMode(true);
};
