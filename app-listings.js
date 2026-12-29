/* Djedovina · Karta — For sale & rent: homes and land advertised on the public property sites,
   shown as a normal property site and tied to the parcels on the map.
   The list is a dated snapshot (listings.json). Every card opens the original advert. */
const L_ALONE = !!window.LISTINGS_ALONE; // the stand-alone page has no parcel map and no photos
const L_LS = "dj-listings", L_SAVED = "dj-listings-saved", L_PAGE = 48;
const L_DEF = { deal: "sale", kind: "", type: "", town: "", q: "", pmin: "", pmax: "", mmin: "", rooms: "", sort: "new", show: "photos", pin: false, drop: false, saved: false };
let lData = null, lLoading = null, lShown = L_PAGE, lMapOn = false;
const lGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const lPut = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
let lF = Object.assign({}, L_DEF, lGet(L_LS, {})), lSaved = new Set(lGet(L_SAVED, []));
const lUrl = u => /^https?:\/\//i.test(u || "") ? esc(u) : "#";
const lEur = n => n == null ? "Price on request" : "€" + Math.round(n).toLocaleString("en-GB");
const lSq = n => n == null ? "" : Math.round(n).toLocaleString("en-GB") + " m²";
const lFold = s => String(s || "").toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const lPer = x => x.price && x.m2 && x.deal === "sale" ? x.price / x.m2 : null;

async function loadListings() {
  if (lData) return lData;
  return lLoading ??= (async () => {
    const r = await fetch("listings.json");
    if (!r.ok) throw new Error("server " + r.status);
    const d = await r.json();
    for (const x of d.items) x.s = lFold([x.type, x.town, x.area, x.addr, x.agency, x.id].join(" "));
    return (lData = d);
  })().catch(e => { lLoading = null; throw e; });
}
function lFiltered() {
  const f = lF, words = lFold(f.q).split(/\s+/).filter(Boolean), n = k => f[k] === "" ? null : +f[k];
  const pmin = n("pmin"), pmax = n("pmax"), mmin = n("mmin"), rooms = n("rooms");
  const out = lData.items.filter(x => (!f.deal || x.deal === f.deal) && (!f.kind || x.kind === f.kind) && (!f.type || x.type === f.type) && (!f.town || x.town === f.town) &&
    (pmin == null || x.price >= pmin) && (pmax == null || (x.price != null && x.price <= pmax)) && (mmin == null || x.m2 >= mmin) && (rooms == null || x.rooms >= rooms) &&
    (!f.pin || x.lat) && (!f.drop || x.was > x.price) && (!f.saved || lSaved.has(x.id)) && words.every(w => x.s.includes(w)));
  const by = (g, dir) => (a, b) => { const p = g(a), q = g(b); return p == null ? (q == null ? 0 : 1) : q == null ? -1 : (p < q ? -1 : p > q ? 1 : 0) * dir; };
  out.sort({ new: by(x => x.since, -1), low: by(x => x.price, 1), high: by(x => x.price, -1), per: by(lPer, 1), big: by(x => x.m2, -1) }[f.sort] || by(x => x.since, -1));
  return out;
}
const lById = id => lData.items.find(x => x.id === id);
const lFacts = x => [x.type, lSq(x.m2), x.rooms ? x.rooms + (x.roomsPlus ? "+" : "") + (x.rooms === 1 ? " room" : " rooms") : "", x.baths ? x.baths + (x.baths === 1 ? " bath" : " baths") : ""].filter(Boolean).join(" · ");
const lWhere = x => [x.addr, x.area, x.town].filter((v, i, a) => v && a.indexOf(v) === i).join(", ");
// one link per advert: the site's name first, then numbers when the same site has it more than once
function lLinks(x) {
  const by = new Map(); for (const [n, u] of x.links) by.set(n, (by.get(n) || []).concat(u));
  return [...by].map(([n, us]) => us.slice(0, 6).map((u, i) => `<a href="${lUrl(u)}" target="_blank" rel="noopener noreferrer">${i ? i + 1 : esc(n)}</a>`).join(", ") + (us.length > 6 ? ` and ${us.length - 6} more` : "")).join(" · ");
}
const lPrice = x => `${lEur(x.price)}${x.deal === "rent" && x.price ? "<small>a month</small>" : lPer(x) ? `<small>${lEur(lPer(x))}/m²</small>` : ""}`;
const lDrop = x => x.was > x.price ? `<div class="ldrop">Was ${lEur(x.was)}, down ${Math.round(100 * (x.was - x.price) / x.was)}%</div>` : "";
const lPin = x => !x.lat ? "" : L_ALONE ? `<a href="https://www.google.com/maps?q=${+x.lat},${+x.lng}" target="_blank" rel="noopener">${x.exact ? "Map" : "Map (area)"}</a>` : `<button data-l="map" data-id="${esc(x.id)}">${x.exact ? "Show on map" : "Show area on map"}</button>`;
function lCard(x) {
  const pic = x.img && !L_ALONE ? `<img src="${lUrl(x.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="nop">${L_ALONE ? "Photos are in the advert" : "No photo"}</span>`;
  return `<article class="lcard"><div class="lpic"><a class="lpic" style="position:absolute;inset:0;aspect-ratio:auto" href="${lUrl(x.links[0][1])}" target="_blank" rel="noopener noreferrer" aria-label="Open the advert">${pic}</a>
    <span class="ltag">${x.deal === "rent" ? "To rent" : "For sale"}</span><button class="lsave${lSaved.has(x.id) ? " on" : ""}" data-l="save" data-id="${esc(x.id)}" aria-pressed="${lSaved.has(x.id)}" aria-label="Save this listing">${lSaved.has(x.id) ? "♥" : "♡"}</button></div>
    <div class="lin"><div class="lprice">${lPrice(x)}</div>${lDrop(x)}<div class="lfacts">${esc(lFacts(x))}</div><div class="lwhere">${esc(lWhere(x))}</div>
    <div class="lsrc">${x.agency ? esc(x.agency) + " · " : ""}${lLinks(x)}</div>
    <div class="lact"><a class="open" href="${lUrl(x.links[0][1])}" target="_blank" rel="noopener noreferrer">Open advert</a>${lPin(x)}</div></div></article>`;
}
const lRow = x => `<tr><td><a href="${lUrl(x.links[0][1])}" target="_blank" rel="noopener noreferrer">${esc(x.type)}</a></td><td>${x.deal === "rent" ? "Rent" : "Sale"}</td><td>${esc(lWhere(x))}</td><td class="num">${lEur(x.price)}</td><td class="num">${lSq(x.m2) || "—"}</td><td class="num">${lPer(x) ? lEur(lPer(x)) : "—"}</td><td class="num">${x.rooms ? x.rooms + (x.roomsPlus ? "+" : "") : "—"}</td><td>${lLinks(x)}</td><td><div class="lact">${lPin(x)}</div></td></tr>`;

function lShell() {
  const el = document.getElementById("listingsView"), opt = (v, l, c) => `<option value="${esc(v)}"${v === c ? " selected" : ""}>${esc(l)}</option>`;
  const uniq = k => [...new Set(lData.items.map(x => x[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "hr"));
  const seg = (k, list) => `<div class="lseg" role="group">${list.map(([v, l]) => `<button data-l="set" data-k="${k}" data-v="${v}" class="${lF[k] === v ? "on" : ""}" aria-pressed="${lF[k] === v}">${l}</button>`).join("")}</div>`;
  el.innerHTML = `<div class="lbar">${seg("deal", [["sale", "Buy"], ["rent", "Rent"], ["", "All"]])}${seg("kind", [["", "Everything"], ["home", "Homes"], ["land", "Land"]])}
    <input type="search" id="lQ" placeholder="Street, area, type or agency" aria-label="Search listings" value="${esc(lF.q)}">
    <select id="lTown" aria-label="Town">${opt("", "All towns", lF.town)}${uniq("town").map(t => opt(t, t, lF.town)).join("")}</select>
    <select id="lType" aria-label="Type">${opt("", "All types", lF.type)}${uniq("type").map(t => opt(t, t, lF.type)).join("")}</select>
    <input type="number" id="lPmin" min="0" placeholder="Min €" aria-label="Lowest price" value="${esc(lF.pmin)}"><input type="number" id="lPmax" min="0" placeholder="Max €" aria-label="Highest price" value="${esc(lF.pmax)}">
    <button class="lmoreb" data-l="more-filters">More filters</button>
    <input type="number" id="lMmin" min="0" placeholder="Min m²" aria-label="Smallest size" value="${esc(lF.mmin)}">
    <select id="lRooms" aria-label="Rooms">${[["", "Any rooms"], ["2", "2+ rooms"], ["3", "3+ rooms"], ["4", "4+ rooms"], ["5", "5+ rooms"]].map(o => opt(o[0], o[1], String(lF.rooms))).join("")}</select>
    ${[["drop", "Price cut"], ["pin", "Has a location"], ["saved", "♥ Saved"]].map(([k, l]) => `<button data-l="flip" data-k="${k}" class="lx${lF[k] ? " on" : ""}" aria-pressed="${!!lF[k]}">${l}</button>`).join("")}<button data-l="clear">Clear</button></div>
    <div class="lbody"><div class="lhead"><h2 id="lCount"></h2><span class="muted" id="lSub"></span><select id="lSort" aria-label="Sort">${[["new", "Newest first"], ["low", "Lowest price"], ["high", "Highest price"], ["per", "Lowest € per m²"], ["big", "Largest first"]].map(o => opt(o[0], o[1], lF.sort)).join("")}</select>${seg("show", [["photos", L_ALONE ? "Cards" : "Photos"], ["table", "Table"]])}${L_ALONE ? "" : `<button data-l="tomap">Map</button>`}</div>
    <div id="lList"></div><p class="lnote">${esc(lData.note)}</p></div>`;
  for (const [id, k, ev] of [["lQ", "q", "input"], ["lPmin", "pmin", "input"], ["lPmax", "pmax", "input"], ["lMmin", "mmin", "input"], ["lTown", "town", "change"], ["lType", "type", "change"], ["lRooms", "rooms", "change"], ["lSort", "sort", "change"]]) {
    let t; document.getElementById(id).addEventListener(ev, e => { clearTimeout(t); t = setTimeout(() => { lF[k] = e.target.value; lShown = L_PAGE; lList(); }, ev === "input" ? 250 : 0); });
  }
}
function lList() {
  lPut(L_LS, lF);
  const all = lFiltered(), part = all.slice(0, lShown), el = document.getElementById("lList"), prices = all.map(lPer).filter(Boolean).sort((a, b) => a - b);
  document.getElementById("lCount").textContent = `${all.length.toLocaleString("en-GB")} ${all.length === 1 ? "listing" : "listings"}`;
  document.getElementById("lSub").textContent = prices.length > 4 && (lF.kind || lF.type) ? `Middle asking price ${lEur(prices[prices.length >> 1])}/m²` : "";
  el.innerHTML = !all.length ? `<div class="empty">Nothing matches these filters. <button data-l="clear">Clear filters</button></div>` :
    (lF.show === "table" ? `<div class="tblwrap"><table class="ltbl" data-own><thead><tr><th>Type</th><th>Deal</th><th>Where</th><th class="num">Price</th><th class="num">Size</th><th class="num">€/m²</th><th class="num">Rooms</th><th>Adverts</th><th></th></tr></thead><tbody>${part.map(lRow).join("")}</tbody></table></div>` : `<div class="lgrid">${part.map(lCard).join("")}</div>`) +
    (all.length > part.length ? `<button class="lmore" data-l="more">Show more (${(all.length - part.length).toLocaleString("en-GB")} left)</button>` : "");
  if (lMapOn) lDraw();
}
async function renderListings() {
  const el = document.getElementById("listingsView");
  if (!lData) el.innerHTML = `<div class="lbody"><p class="muted">Loading listings…</p></div>`;
  try { await loadListings(); } catch (e) { el.innerHTML = `<div class="lbody"><div class="empty">The listings could not be loaded (${esc(e.message)}). <button data-l="retry">Try again</button></div></div>`; return; }
  lShell(); lList();
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-l]"); if (!b) return;
  const a = b.dataset.l, id = b.dataset.id;
  if (a === "set" || a === "flip") { lF[b.dataset.k] = a === "flip" ? !lF[b.dataset.k] : b.dataset.v; lShown = L_PAGE; lShell(); lList(); }
  else if (a === "clear") { lF = Object.assign({}, L_DEF, { show: lF.show }); lShown = L_PAGE; lShell(); lList(); }
  else if (a === "more") { lShown += L_PAGE; lList(); }
  else if (a === "retry") renderListings();
  else if (a === "more-filters") b.closest(".lbar").classList.toggle("all");
  else if (a === "save") { lSaved.has(id) ? lSaved.delete(id) : lSaved.add(id); lPut(L_SAVED, [...lSaved]); const on = lSaved.has(id); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.textContent = on ? "♥" : "♡"; }
  else if (a === "map") lShowOnMap(id);
  else if (a === "tomap") { setView("map"); lSetMap(true); }
  else if (a === "parcel") lParcel(id, b);
  else if (a === "site") lSite(id);
});

/* ---------- the map: markers, the parcel under a listing, listings next to a parcel ---------- */
if (!L_ALONE) {
  VIEW_TITLE.listings = "For sale & rent";
  const setViewL = setView;
  setView = function (v) { setViewL(v); document.getElementById("listingsView").classList.toggle("open", v === "listings"); if (v === "listings") renderListings(); };
  const openProspectL = window.openProspect;
  window.openProspect = function (id) { document.getElementById("listingsView").classList.remove("open"); openProspectL(id); };
  document.getElementById("listBtn").onclick = () => lSetMap(!lMapOn);
}
const lPoint = x => ({ type: "Feature", geometry: { type: "Point", coordinates: [x.lng, x.lat] }, properties: { id: x.id, label: x.price == null ? "?" : x.price >= 1e6 ? "€" + (x.price / 1e6).toFixed(1) + "M" : x.price >= 1e4 ? "€" + Math.round(x.price / 1e3) + "k" : "€" + Math.round(x.price), land: x.kind === "land" ? 1 : 0 } });
function lDraw() {
  if (!map || !map.getLayer("parcel-fill")) return;
  const geo = { type: "FeatureCollection", features: lMapOn && lData ? lFiltered().filter(x => x.lat).map(lPoint) : [] };
  if (map.getSource("listings")) { map.getSource("listings").setData(geo); return; }
  map.addSource("listings", { type: "geojson", data: geo, cluster: true, clusterRadius: 46, clusterMaxZoom: 15 });
  map.addLayer({ id: "list-cluster", type: "circle", source: "listings", filter: ["has", "point_count"], paint: { "circle-color": "#E9E0C9", "circle-radius": ["step", ["get", "point_count"], 15, 20, 19, 100, 25], "circle-stroke-color": "#141F26", "circle-stroke-width": 2 } });
  map.addLayer({ id: "list-count", type: "symbol", source: "listings", filter: ["has", "point_count"], layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Open Sans Semibold"], "text-size": 12, "text-allow-overlap": true }, paint: { "text-color": "#141F26" } });
  map.addLayer({ id: "list-dot", type: "circle", source: "listings", filter: ["!", ["has", "point_count"]], paint: { "circle-color": ["case", ["==", ["get", "land"], 1], "#93A467", "#D6845A"], "circle-radius": 8, "circle-stroke-color": "#E9E0C9", "circle-stroke-width": 2 } });
  map.addLayer({ id: "list-label", type: "symbol", source: "listings", filter: ["!", ["has", "point_count"]], layout: { "text-field": ["get", "label"], "text-font": ["Open Sans Semibold"], "text-size": 12, "text-offset": [0, 1.5] }, paint: { "text-color": "#E9E0C9", "text-halo-color": "#141F26", "text-halo-width": 2 } });
  map.on("click", "list-cluster", async e => { const f = e.features[0], z = await map.getSource("listings").getClusterExpansionZoom(f.properties.cluster_id); map.easeTo({ center: f.geometry.coordinates, zoom: Math.min(z + 0.3, 17) }); });
  map.on("click", "list-dot", e => lPopup(e.features[0].properties.id));
  for (const l of ["list-cluster", "list-dot"]) { map.on("mouseenter", l, () => { map.getCanvas().style.cursor = "pointer"; }); map.on("mouseleave", l, () => { map.getCanvas().style.cursor = ""; }); }
}
async function lSetMap(on) {
  lMapOn = on; document.getElementById("listBtn").classList.toggle("on", on);
  if (on) try { await loadListings(); } catch (e) { toast("Could not load the listings: " + e.message, "bad"); }
  lDraw();
}
function lPopup(id) {
  const x = lById(id); if (!x) return;
  document.querySelectorAll(".maplibregl-popup").forEach(p => p.remove());
  new maplibregl.Popup({ maxWidth: "300px" }).setLngLat([x.lng, x.lat]).setHTML(`<div class="lpop">${x.img ? `<img src="${lUrl(x.img)}" alt="" referrerpolicy="no-referrer">` : ""}<div class="lprice">${lPrice(x)}</div>${lDrop(x)}<div>${esc(lFacts(x))}</div><div class="muted">${esc(lWhere(x))}</div><div>${lLinks(x)}</div>` +
    `<div class="muted small">${x.exact ? "Pin placed by the advertiser: it can be off by a few houses." : "The advert gives only the area, not the address."}</div>` +
    (x.exact ? `<div class="popact"><button data-l="parcel" data-id="${esc(id)}">Plot under this pin</button>${x.kind === "land" ? `<button data-l="site" data-id="${esc(id)}">Test as a site</button>` : ""}</div><div id="lPar"></div>` : "") + `</div>`).addTo(map);
}
async function lShowOnMap(id) { const x = lById(id); setView("map"); await lSetMap(true); map.flyTo({ center: [x.lng, x.lat], zoom: x.exact ? 17 : 14.8, offset: [0, Math.min(190, map.getContainer().clientHeight / 4)] }); lPopup(id); }
async function lParcel(id, btn) {
  const x = lById(id), out = document.getElementById("lPar"); btn.disabled = true; out.textContent = "Looking up the plot…";
  try {
    const m = ((await api(`what=parcel_at&lat=${x.lat}&lon=${x.lng}`, KEY)).matches || [])[0];
    out.innerHTML = m ? `<div class="lnear"><b>Parcel ${esc(m.parcel_no)}</b> ${esc(m.ko || "")}${m.area_m2 ? " · " + lSq(m.area_m2) : ""}${m.prospect ? `<br>Already in Operations: ${esc(m.prospect)}` : ""}${x.kind === "land" && x.m2 && m.area_m2 ? `<br>${Math.abs(m.area_m2 - x.m2) / x.m2 < 0.05 ? "Size matches the advert" : `The advert says ${lSq(x.m2)}: this may be the wrong plot, or several plots`}` : ""}<a href="${esc(regUrl(m.nat_ref))}" target="_blank" rel="noopener">State registry</a></div>` : `<div class="lnear">No plot of ours under this pin.</div>`;
  } catch (e) { out.textContent = "Lookup failed: " + e.message; }
  btn.disabled = false;
}
function lSite(id) {
  const x = lById(id); document.querySelectorAll(".maplibregl-popup").forEach(p => p.remove());
  if (x.price) siteIn.land = x.price;
  siteMode(true); toast(`Tap the plots of this listing. The asking price ${lEur(x.price)} is filled in.`);
}
function lMetres(x, lat, lon) { return Math.hypot((x.lng - lon) * 111320 * Math.cos(lat * Math.PI / 180), (x.lat - lat) * 111320); }
if (!L_ALONE) {
  const openPopupL = openParcelPopup;
  openParcelPopup = function (p, at) {
    if (lMapOn && at && map.getLayer("list-dot") && map.queryRenderedFeatures(map.project(at), { layers: ["list-dot", "list-cluster"] }).length) return; // the marker's own popup opens
    openPopupL(p, at);
    if (siteOn || !isFinite(+p.lat)) return;
    loadListings().then(() => {
      const near = lData.items.filter(x => x.exact).map(x => [lMetres(x, +p.lat, +p.lon), x]).filter(y => y[0] < 150).sort((a, b) => a[0] - b[0]), box = [...document.querySelectorAll(".maplibregl-popup-content")].pop();
      if (!near.length || !box) return;
      const d = document.createElement("div"); d.className = "lnear";
      d.innerHTML = `<b>Advertised within 150 m: ${near.length}</b>` + near.slice(0, 4).map(([m, x]) => `<a href="${lUrl(x.links[0][1])}" target="_blank" rel="noopener noreferrer">${lEur(x.price)} · ${esc(x.type)} ${lSq(x.m2)} · ${Math.round(m)} m</a>`).join("");
      box.appendChild(d);
    }).catch(() => {});
  };
}
