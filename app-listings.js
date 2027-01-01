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

// "Put Ograde 16" is a street number; "Split 3" is a district, "27. rujna" a date, "21311" a postcode
const lNumbered = a => !!a && !/^split 3$/i.test(a.trim()) && /\p{L}\s+\d{1,3}\s?[a-z]?(?=$|[\s,])/iu.test(a);
async function loadListings() {
  if (lData) return lData;
  return lLoading ??= (async () => {
    const r = await fetch("listings.json");
    if (!r.ok) throw new Error("server " + r.status);
    const d = await r.json();
    for (const x of d.items) {
      x.s = lFold([x.type, x.name, x.town, x.area, x.addr, x.agency, x.id].join(" "));
      // Agencies often drop a pin hundreds of metres from the building. Only an advert that also gives
      // a street number counts as exact; x.placed marks the advertiser's other pins, x.at a pin at a checked address.
      if (x.exact && !lNumbered(x.addr)) { x.exact = false; x.placed = true; }
      if ((x.ids || []).some(i => lSaved.has(i))) lSaved.add(x.id); // cards joined into this one
    }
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
const lWhere = x => [x.name, x.addr, x.area, x.town].filter((v, i, a) => v && a.indexOf(v) === i).join(", ");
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
    <div class="lact"><a class="open" href="${lUrl(x.links[0][1])}" target="_blank" rel="noopener noreferrer">Open advert</a>${!L_ALONE && x.exact && x.kind === "land" ? `<button data-l="find" data-id="${esc(x.id)}">Find the plot</button>` : lPin(x)}</div></div></article>`;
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
    <div class="lbody"><div class="lhead"><h2 id="lCount"></h2><span class="muted" id="lSub"></span><select id="lSort" aria-label="Sort">${[["new", "Newest first"], ["low", "Lowest price"], ["high", "Highest price"], ["per", "Lowest € per m²"], ["big", "Largest first"]].map(o => opt(o[0], o[1], lF.sort)).join("")}</select>${seg("show", [["photos", L_ALONE ? "Cards" : "Photos"], ["table", "Table"], ["prices", "Prices"]])}${L_ALONE ? "" : `<button data-l="tomap">Map</button>`}</div>
    <div id="lList"></div><p class="lnote">${esc(typeof LANG !== "undefined" && LANG === "hr" ? "Pročitano s portala nekretnine.hr i gohome.hr (koji okuplja Njuškalo, Crozillu i agencije) 29. prosinca 2026. Ovo je snimka, ne živi popis: provjerite oglas prije poziva. Cijene su tražene cijene. Samo domovi i zemljište, bez poslovnih prostora i garaža." : lData.note)}</p></div>`;
  for (const [id, k, ev] of [["lQ", "q", "input"], ["lPmin", "pmin", "input"], ["lPmax", "pmax", "input"], ["lMmin", "mmin", "input"], ["lTown", "town", "change"], ["lType", "type", "change"], ["lRooms", "rooms", "change"], ["lSort", "sort", "change"]]) {
    let t; document.getElementById(id).addEventListener(ev, e => { clearTimeout(t); t = setTimeout(() => { lF[k] = e.target.value; lShown = L_PAGE; lList(); }, ev === "input" ? 250 : 0); });
  }
}
function lList() {
  lPut(L_LS, lF);
  const all = lFiltered(), part = all.slice(0, lShown), el = document.getElementById("lList"), prices = all.map(lPer).filter(Boolean).sort((a, b) => a - b);
  document.getElementById("lCount").textContent = `${all.length.toLocaleString("en-GB")} ${all.length === 1 ? "listing" : "listings"}`;
  document.getElementById("lSub").textContent = prices.length > 4 && (lF.kind || lF.type) ? `Middle asking price ${lEur(prices[prices.length >> 1])}/m²` : "";
  if (lF.show === "prices") { el.innerHTML = lPrices(); if (lMapOn) lDraw(); return; }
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
  else if (a === "next") lPopup(id);
  else if (a === "find") lShowOnMap(id).then(() => document.querySelector('.lpop [data-l="parcel"]')?.click());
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
  lMark(x, new maplibregl.Popup({ maxWidth: "300px", anchor: "bottom", offset: 20 })).setLngLat([x.lng, x.lat]).setHTML(`<div class="lpop">${x.img ? `<img src="${lUrl(x.img)}" alt="" referrerpolicy="no-referrer">` : ""}<div class="lprice">${lPrice(x)}</div>${lDrop(x)}<div>${esc(lFacts(x))}</div><div class="muted">${esc(lWhere(x))}</div><div>${lLinks(x)}</div>` +
    `<div class="muted small">${x.exact ? "Pin placed by the advertiser: it can be off by a few houses." : x.at ? "Approximate: this is the building's address. The exact plot is not confirmed." : x.placed ? "Approximate: the advertiser placed this pin without a street number. It can be several hundred metres off." : "The advert gives only the area, not the address. The ring marks the middle of the area, not the property."}</div>` +
    lSame(x) +
    (x.exact ? `<div class="popact"><button data-l="parcel" data-id="${esc(id)}">Plot under this pin</button>${x.kind === "land" ? `<button data-l="site" data-id="${esc(id)}">Test as a site</button>` : ""}</div><div id="lPar"></div>` : "") + `</div>`).addTo(map);
}
// a ring on the map shows which point the open card belongs to
function lMark(x, pop) {
  const geo = { type: "Feature", geometry: { type: "Point", coordinates: [x.lng, x.lat] }, properties: {} };
  const draw = () => {
    if (!map.getSource("list-sel")) {
      map.addSource("list-sel", { type: "geojson", data: geo });
      map.addLayer({ id: "list-sel", type: "circle", source: "list-sel", paint: { "circle-radius": 15, "circle-color": "#D6845A", "circle-opacity": 0.35, "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 3 } });
    } else map.getSource("list-sel").setData(geo);
  };
  if (map.getLayer("parcel-fill")) draw(); else map.once("idle", () => { if (pop.isOpen()) draw(); });
  pop.on("close", () => { if (map.getSource("list-sel") && !document.querySelector(".lpop")) map.getSource("list-sel").setData({ type: "FeatureCollection", features: [] }); });
  return pop;
}
// several adverts can share one point: step through them, because only the top marker can be pressed
function lSame(x) {
  const all = lFiltered().filter(y => y.lat === x.lat && y.lng === x.lng), i = all.indexOf(x);
  return all.length < 2 || i < 0 ? "" : `<div class="popact"><button data-l="next" data-id="${esc(all[(i + 1) % all.length].id)}">Next here (${i + 1} of ${all.length})</button></div>`;
}
async function lShowOnMap(id) { const x = lById(id); setView("map"); await lSetMap(true); map.flyTo({ center: [x.lng, x.lat], zoom: x.exact ? 18 : x.at || x.placed ? 17 : 16, offset: [0, Math.min(190, map.getContainer().clientHeight / 4)] }); lPopup(id); }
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

/* ---------- an advert becomes a prospect ----------
   The plot under the advertiser's pin is looked up first and shown; nothing is saved until the second press. */
const lMid = a => { const s = a.slice().sort((p, q) => p - q); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const lProsName = (x, m) => `${x.kind === "land" ? "Land" : x.type}, ${x.area || x.town}${m ? ` (${m.parcel_no})` : ""}`;
let lMatch = {};
if (!L_ALONE) {
  const parcelV24 = lParcel;
  lParcel = async function (id, btn) {
    const x = lById(id), out = document.getElementById("lPar"); btn.disabled = true; out.textContent = "Looking up the plot…";
    try {
      const m = ((await api(`what=parcel_at&lat=${x.lat}&lon=${x.lng}`, KEY)).matches || [])[0]; lMatch[id] = m || null;
      if (!m) { out.innerHTML = `<div class="lnear">No plot of ours under this pin.</div>`; return; }
      const off = x.kind === "land" && x.m2 && m.area_m2 ? Math.abs(m.area_m2 - x.m2) / x.m2 : null;
      const mine = opsData.find(o => o.name === m.prospect);
      out.innerHTML = `<div class="lnear"><b>Parcel ${esc(m.parcel_no)}</b> ${esc(m.ko || "")}${m.area_m2 ? " · " + lSq(m.area_m2) : ""}<br>${off == null ? "" : off < 0.05 ? "Size matches the advert" : `The advert says ${lSq(x.m2)}: this may be the wrong plot, or several plots`}
        <a href="${esc(regUrl(m.nat_ref))}" target="_blank" rel="noopener">State registry</a>
        ${mine ? `<button class="add" data-click="openProspect(${+mine.id})">Open the prospect</button>` : m.prospect ? `<span>Already in Operations: ${esc(m.prospect)}</span>` : `<button class="add" data-l="prospect" data-id="${esc(id)}">${off != null && off >= 0.05 ? "Make it a prospect anyway" : "Make it a prospect"}</button>`}</div>`;
    } catch (e) { out.textContent = "Lookup failed: " + e.message; }
    finally { btn.disabled = false; }
  };
}
async function lProspect(id, btn) {
  const x = lById(id), m = lMatch[id], name = lProsName(x, m); btn.disabled = true; btn.textContent = "Saving…";
  try {
    const before = new Set(opsData.map(o => o.id));
    await api(`what=add_prospect&label=${encodeURIComponent(name)}&lat=${x.lat}&lon=${x.lng}`, KEY);
    await loadData();
    const o = opsData.filter(p => !before.has(p.id)).find(p => p.name === name) || opsData.filter(p => p.name === name).pop();
    if (!o) { toast(`${name} is saved. Find it in Operations.`); btn.textContent = "Saved ✓"; return; }
    const text = `From an advert: asking price ${lEur(x.price)}${x.m2 ? `, ${lSq(x.m2)}` : ""}${lPer(x) ? `, ${lEur(lPer(x))} per m²` : ""}. ${x.agency ? x.agency + ". " : ""}${x.links.slice(0, 3).map(l => l[1]).join(" ")}`;
    let noted = true; try { await api(`what=journal_add&prospect=${o.id}&text=${encodeURIComponent(text)}`, KEY); } catch (e) { noted = false; }
    toast(noted ? `${name} is in Operations, with the asking price and the advert in its journal ✓` : `${name} is in Operations. Its note with the asking price could not be saved.`);
    openProspect(o.id);
  } catch (e) { btn.disabled = false; btn.textContent = "Make it a prospect"; toast("Could not save the prospect: " + e.message, "bad"); }
}

/* ---------- prices by area ---------- */
const L_MIN = 4; // fewer adverts than this say nothing about an area
function lAreas(items) {
  const g = new Map();
  for (const x of items) { const p = lPer(x); if (!p) continue; const k = x.town + "|" + (x.area && x.area !== x.town ? x.area : ""); if (!g.has(k)) g.set(k, []); g.get(k).push(x); }
  return [...g].map(([k, xs]) => { const [town, area] = k.split("|"), ps = xs.map(lPer).sort((a, b) => a - b), at = xs.filter(x => x.lat);
    return { town, area, n: xs.length, mid: lMid(ps), low: ps[Math.floor(ps.length * .25)], high: ps[Math.min(ps.length - 1, Math.floor(ps.length * .75))], lat: lMid(at.map(x => x.lat)), lng: lMid(at.map(x => x.lng)), located: at.length }; })
    .filter(a => a.n >= L_MIN).sort((a, b) => b.mid - a.mid);
}
function lPrices() {
  const base = Object.assign({}, lF); let kind = lF.kind || (lF.type ? "" : "home");
  lF = Object.assign({}, lF, { deal: "sale", kind }); const items = lFiltered(); lF = base;
  const rows = lAreas(items), top = Math.max(1, ...rows.map(r => r.high)), all = items.map(lPer).filter(Boolean);
  if (!rows.length) return `<div class="empty">Too few adverts with a price and a size to compare areas. Clear some filters.</div>`;
  const what = lF.type ? lF.type : kind === "land" ? "Land" : "Homes";
  return `<div class="lprhead"><p><b>${esc(what)} for sale: middle asking price ${lEur(lMid(all))} per m²</b><br><span class="muted">From ${all.length.toLocaleString("en-GB")} adverts. The bar runs from the lower to the upper quarter of prices; the mark is the middle.</span></p>${L_ALONE ? "" : `<button data-l="prmap" class="${lPrOn ? "on" : ""}">Show prices on the map</button>`}</div>
    <div class="lpr">${rows.map(r => `<button data-l="prpick" data-town="${esc(r.town)}" data-area="${esc(r.area)}"><span class="lprn"><b>${esc(r.area || r.town)}</b><small>${r.area ? esc(r.town) + " · " : ""}${r.n} adverts</small></span><span class="lprb"><i style="left:${100 * r.low / top}%;width:${Math.max(1, 100 * (r.high - r.low) / top)}%"></i><u style="left:${100 * r.mid / top}%"></u></span><span class="lprv">${lEur(r.mid)}</span></button>`).join("")}</div>`;
}
let lPrOn = false;
const L_RAMP = ["#D7C6EE", "#A98AD8", "#7A50B8", "#4A2482"]; // one hue, light to dark: never the stage colours
const lPrSet = on => { lPrOn = on; const b = document.getElementById("prOff"); if (b) b.hidden = !on; document.body.classList.toggle("pricing", on); lPrDraw(); };
function lPrDraw() {
  if (L_ALONE || !map || !map.getLayer("parcel-fill")) return;
  const kind = lF.kind || "home", rows = lPrOn && lData ? lAreas(lData.items.filter(x => x.deal === "sale" && x.kind === kind)).filter(r => r.located >= 3) : [];
  const v = rows.map(r => r.mid).sort((a, b) => a - b), q = f => v[Math.floor((v.length - 1) * f)] || 1;
  const geo = { type: "FeatureCollection", features: rows.map(r => ({ type: "Feature", geometry: { type: "Point", coordinates: [r.lng, r.lat] }, properties: { t: `${r.area || r.town}\n€${Math.round(r.mid).toLocaleString("en-GB")}`, c: L_RAMP[r.mid <= q(.25) ? 0 : r.mid <= q(.5) ? 1 : r.mid <= q(.75) ? 2 : 3], town: r.town, area: r.area } })) };
  if (map.getSource("prices")) return void map.getSource("prices").setData(geo);
  map.addSource("prices", { type: "geojson", data: geo });
  map.addLayer({ id: "price-dot", type: "circle", source: "prices", paint: { "circle-color": ["get", "c"], "circle-radius": 13, "circle-stroke-color": "#141F26", "circle-stroke-width": 2 } });
  map.addLayer({ id: "price-label", type: "symbol", source: "prices", layout: { "text-field": ["get", "t"], "text-font": ["Open Sans Semibold"], "text-size": 13, "text-offset": [0, 1.9], "text-anchor": "top" }, paint: { "text-color": "#E9E0C9", "text-halo-color": "#141F26", "text-halo-width": 2 } });
  map.on("click", "price-dot", e => { const p = e.features[0].properties; lPick(p.town, p.area); });
}
function lPick(town, area) { lF = Object.assign({}, L_DEF, { town, q: area, kind: lF.kind, type: lF.type }); lShown = L_PAGE; if (L_ALONE || document.body.dataset.view === "listings") { lShell(); lList(); } else { lPut(L_LS, lF); setView("listings"); } }
// flats asked for near a building site: used by the Sites calculator
async function lNearPrice(lat, lon) {
  await loadListings();
  for (const km of [1.5, 3, 6]) { const p = lData.items.filter(x => x.deal === "sale" && x.type === "Flat" && x.lat && lPer(x) && lMetres(x, lat, lon) < km * 1000).map(lPer); if (p.length >= 8) return { mid: lMid(p), n: p.length, km }; }
  return null;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-l]"); if (!b) return;
  if (b.dataset.l === "prospect") lProspect(b.dataset.id, b);
  else if (b.dataset.l === "prpick") lPick(b.dataset.town, b.dataset.area);
  else if (b.dataset.l === "prmap") { lPrSet(!lPrOn); b.classList.toggle("on", lPrOn); if (lPrOn) { setView("map"); map.flyTo({ center: [16.47, 43.53], zoom: 11.2 }); } }
});
if (!L_ALONE) {
  const off = document.createElement("div"); off.id = "prOff"; off.hidden = true;
  off.innerHTML = `<span>Lower</span>${L_RAMP.map(c => `<i style="background:${c}"></i>`).join("")}<span>Higher €/m²</span><button>Hide area prices</button>`;
  off.querySelector("button").onclick = () => lPrSet(false);
  document.getElementById("mapwrap").append(off);
  // the flat price near this site, offered under the numbers
  const trayV24 = siteTray;
  siteTray = function () {
    trayV24(); const sums = document.getElementById("siteSums"); if (!siteOn || !site.length || !sums) return;
    const [w, s, e2, n] = boxOf(site[0].g), key = site[0].id;
    lNearPrice((s + n) / 2, (w + e2) / 2).then(r => { if (!r || !site.length || site[0].id !== key || !sums.isConnected || document.getElementById("nearPr")) return;
      const d = document.createElement("p"); d.id = "nearPr"; d.className = "lnear"; d.innerHTML = `Flats within ${r.km} km ask a middle price of <b>${lEur(r.mid)} per m²</b> (${r.n} adverts). Asking prices, not sold prices. <button class="mini">Use it</button>`;
      d.querySelector("button").onclick = () => { siteIn.price = Math.round(r.mid / 10) * 10; try { localStorage.setItem("dj-site-inputs", JSON.stringify(siteIn)); } catch (x) {} siteTray(); }; sums.after(d); }).catch(() => {});
  };
}
