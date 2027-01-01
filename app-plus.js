/* Djedovina · Karta v20 additions, loaded right after app-1.js.
   Kept in its own file so app-1.js (which carries the client configuration) stays unchanged. */

/* ---------- per-user sign-in: emailed sign-in link or 6-digit code (Supabase Auth) ----------
   Only addresses that already exist as users can sign in (shouldCreateUser: false), and the data
   endpoint additionally checks the team list (app_user). */
const mlForm = document.getElementById("mlForm"), otpForm = document.getElementById("otpForm");
const AUTH_ERR = {
  "Signups not allowed for otp": "That email is not on the team list.",
  "Email rate limit exceeded": "Too many sign-in emails just now — wait a minute and try again.",
  "Token has expired or is invalid": "That code is wrong or has expired — request a new link."
};
const authMsg = e => AUTH_ERR[e?.message] || (e?.message || String(e));
mlForm.addEventListener("submit", async ev => {
  ev.preventDefault();
  if (!SUPA) { keyErr.textContent = "The sign-in library did not load — reload the page."; return; }
  const email = document.getElementById("mlEmail").value.trim().toLowerCase();
  if (!email) return;
  document.getElementById("mlGo").disabled = true;
  keyErr.textContent = "sending…";
  const { error } = await SUPA.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } });
  document.getElementById("mlGo").disabled = false;
  if (error) { keyErr.textContent = authMsg(error); return; }
  keyErr.textContent = "";
  document.getElementById("otpTo").textContent = email;
  mlForm.hidden = true; otpForm.hidden = false;
  document.getElementById("otpCode").focus();
});
otpForm.addEventListener("submit", async ev => {
  ev.preventDefault();
  const email = document.getElementById("otpTo").textContent;
  const token = document.getElementById("otpCode").value.trim();
  if (!/^[0-9]{6}$/.test(token)) { keyErr.textContent = "The code is 6 digits."; return; }
  keyErr.textContent = "checking…";
  const { data, error } = await SUPA.auth.verifyOtp({ email, token, type: "email" });
  if (error) { keyErr.textContent = authMsg(error); return; }
  AUTH_TOKEN = data.session?.access_token ?? null;
  await enterWithSession(data.session);
});
document.getElementById("otpBack").onclick = () => { otpForm.hidden = true; mlForm.hidden = false; keyErr.textContent = ""; };
async function enterWithSession(session) {
  if (!session) return false;
  AUTH_TOKEN = session.access_token;
  try { await api("what=pins", ""); KEY = ""; keyErr.textContent = ""; boot(); return true; }
  catch (e) {
    keyErr.textContent = (session.user?.email || "This account") + " is signed in but not on the team list.";
    return false;
  }
}

/* ---------- buttons inside generated HTML (CSP-safe) ----------
   The security policy blocks inline onclick= handlers, so generated HTML carries
   data-click="fn(1, 'text', this)" or data-change="fn(2, this.value, this)" instead. Only the
   functions below can be called, and only with literal arguments (numbers, quoted text, null,
   true/false, this, this.value) — no code is evaluated. */
const ACT_FNS = new Set(["crmAddDocument", "crmAliasDelete", "crmBack", "crmDone", "crmEditContact", "crmEditInteraction",
  "crmLogMeeting", "crmOpenContact", "crmOpenInteraction", "crmRemoveDoc", "crmRemovePart", "crmShowMode", "djAdd", "djLink",
  "djLinkQ", "djLocate", "djNewPerson", "djOffer", "djPersonStatus", "djPersonStatusQuiet", "djSaveExtract", "djStage",
  "djWatch", "featGo", "openFolio", "openProspect", "pplFamily", "reloadActivitySoon", "togglePerson", "setView"]);
function parseActs(src) {
  const calls = []; let i = 0;
  const ws = () => { while (i < src.length && /\s/.test(src[i])) i++; };
  while (true) {
    ws(); if (i >= src.length) break;
    const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i)); if (!m) throw new Error("bad action at " + i);
    const name = m[0]; i += name.length; ws();
    if (src[i] !== "(") throw new Error("expected ( after " + name); i++;
    const args = [];
    while (true) {
      ws();
      if (src[i] === ")") { i++; break; }
      const c = src[i];
      if (c === "'" || c === '"') {
        let s = ""; i++;
        while (i < src.length && src[i] !== c) { if (src[i] === "\\" && i + 1 < src.length) i++; s += src[i++]; }
        if (src[i] !== c) throw new Error("unterminated text"); i++; args.push({ v: s });
      } else {
        const t = /^(this\.value|this|null|true|false|undefined|-?\d+(?:\.\d+)?(?:e[-+]?\d+)?)/i.exec(src.slice(i));
        if (!t) throw new Error("unsupported argument at " + i);
        i += t[0].length;
        const w = t[0];
        args.push(w === "this" ? { self: true } : w === "this.value" ? { value: true } : { v: w === "null" ? null : w === "true" ? true : w === "false" ? false : w === "undefined" ? undefined : Number(w) });
      }
      ws(); if (src[i] === ",") { i++; continue; }
      if (src[i] === ")") { i++; break; }
      throw new Error("expected , or ) at " + i);
    }
    calls.push({ name, args }); ws();
    if (src[i] === ";") i++;
  }
  return calls;
}
function runActs(src, el) {
  let calls;
  try { calls = parseActs(src); } catch (e) { console.error("djAct:", e.message, src); return; }
  for (const c of calls) {
    const fn = ACT_FNS.has(c.name) ? (window[c.name] || (c.name === "setView" ? setView : null)) : null;
    if (typeof fn !== "function") { console.error("djAct: not allowed or missing", c.name); return; }
    fn(...c.args.map(a => a.self ? el : a.value ? el.value : a.v));
  }
}
document.addEventListener("click", e => { const el = e.target.closest("[data-click]"); if (el) { e.preventDefault(); runActs(el.dataset.click, el); } });
document.addEventListener("change", e => { const el = e.target.closest("[data-change]"); if (el) runActs(el.dataset.change, el); });

/* ---------- tools menu (phones) ---------- */
const moreBtn = document.getElementById("moreBtn"), toolsBox = document.getElementById("tools");
moreBtn.onclick = e => { e.stopPropagation(); const o = toolsBox.classList.toggle("open"); moreBtn.setAttribute("aria-expanded", String(o)); };
toolsBox.addEventListener("click", e => { if (e.target.closest("button") && window.matchMedia("(max-width:900px)").matches) { toolsBox.classList.remove("open"); moreBtn.setAttribute("aria-expanded", "false"); } });
document.addEventListener("click", e => { if (!e.target.closest("#tools") && toolsBox.classList.contains("open")) { toolsBox.classList.remove("open"); moreBtn.setAttribute("aria-expanded", "false"); } });

/* ---------- buildable zones (ISPU) ----------
   Overlay of the buildable-zone polygons for the visible area (map-data what=zones) and, when the
   parcels carry buildable_status, parcel colours by inside / partial / outside. Zones load from
   zoom 12 up so one request never spans the whole county. */
const ZONES_MIN_ZOOM = 12;
let zonesOn = false, zonesSeq = 0, lastZonesKey = "", zonesAbort = null;
const BUILDABLE_FILL = ["match", ["coalesce", ["get", "buildable_status"], ""],
  "inside", "#8FBF7F", "partial", "#D9B25E", "outside", "#5c6a75", ["get", "color"]];
async function loadZones() {
  if (!map || !zonesOn) return;
  if (map.getZoom() < ZONES_MIN_ZOOM) { if (map.getSource("zones")) map.getSource("zones").setData({ type: "FeatureCollection", features: [] }); lastZonesKey = ""; return; }
  const v = map.getBounds(), dx = (v.getEast() - v.getWest()) * 0.25, dy = (v.getNorth() - v.getSouth()) * 0.25, z = map.getZoom();
  const within = q => q && v.getWest() >= q[0] && v.getSouth() >= q[1] && v.getEast() <= q[2] && v.getNorth() <= q[3] && z - q[4] < 2;
  if (within(lastZonesKey) || within(zonesAbort?.box)) return; // here already, or on its way
  const key = [v.getWest() - dx, v.getSouth() - dy, v.getEast() + dx, v.getNorth() + dy, z];
  const seq = ++zonesSeq;
  zonesAbort?.abort(); const stop = zonesAbort = new AbortController(); stop.box = key;
  try {
    const d = await api(`what=zones&minlon=${key[0].toFixed(5)}&minlat=${key[1].toFixed(5)}&maxlon=${key[2].toFixed(5)}&maxlat=${key[3].toFixed(5)}`, undefined, stop.signal);
    if (seq !== zonesSeq || !zonesOn) return;
    lastZonesKey = key;
    const geo = d && d.type === "FeatureCollection" ? d : { type: "FeatureCollection", features: [] };
    if (map.getSource("zones")) map.getSource("zones").setData(geo);
    else {
      map.addSource("zones", { type: "geojson", data: geo });
      const before = map.getLayer("parcel-fill") ? "parcel-fill" : undefined;
      map.addLayer({ id: "zones-fill", type: "fill", source: "zones", paint: { "fill-color": "#8FBF7F", "fill-opacity": 0.12 } }, before);
      map.addLayer({ id: "zones-line", type: "line", source: "zones", paint: { "line-color": "#E9E0C9", "line-width": 1.4, "line-dasharray": [3, 2] } });
    }
  } catch (e) { /* overlay is best-effort */ }
  if (zonesAbort === stop) zonesAbort = null;
}
function setZones(on) {
  zonesOn = on;
  document.getElementById("zonesBtn").classList.toggle("on", on);
  document.getElementById("legendZones").hidden = !on;
  document.getElementById("legendStages").hidden = on;
  if (!map) return;
  for (const l of ["zones-fill", "zones-line"]) if (map.getLayer(l)) map.setLayoutProperty(l, "visibility", on ? "visible" : "none");
  if (map.getLayer("parcel-fill")) {
    map.setPaintProperty("parcel-fill", "fill-color", on ? BUILDABLE_FILL : ["get", "color"]);
    map.setPaintProperty("parcel-line", "line-color", on ? BUILDABLE_FILL : ["get", "color"]);
  }
  if (on) { lastZonesKey = ""; loadZones(); }
}
document.getElementById("zonesBtn").onclick = () => setZones(!zonesOn);

/* ---------- boot additions: "where am I" and the zones overlay follow the map ---------- */
let zonesTimer = null;
const bootV19 = boot;
boot = async function (...args) {
  const first = !booted;
  const r = await bootV19.apply(this, args);
  if (first && map) {
    // "Where am I" for site visits (needs the browser's location permission).
    map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true, showAccuracyCircle: true }));
    map.on("moveend", () => { if (!zonesOn) return; clearTimeout(zonesTimer); zonesTimer = setTimeout(() => { if (!map.isMoving()) loadZones(); }, 250); });
  }
  return r;
};
