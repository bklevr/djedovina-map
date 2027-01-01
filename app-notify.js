/* Djedovina · Karta — notifications on this device: switch them on, choose what and when, send a test.
   The bell list itself is in app-4.js; the messages are received by sw.js. */
const N_KINDS = [["court", "New court notices on our parcels"], ["deadline", "Court deadlines, 7 days and 1 day before"], ["owner", "Owner changes on watched items"],
  ["step", "Next steps due today"], ["team", "Work by the team (stages, prospects, meetings)"], ["draft", "Shared site drafts"]];
const nBox = document.createElement("div"); nBox.id = "notifyBox";
document.getElementById("alist").before(nBox);
{ // this device first, then the list with its own two switches
  const rows = [document.getElementById("swOn"), document.getElementById("swNotices")].map(i => i.closest(".swrow"));
  document.querySelector("#alertsSide > p.muted").before(nBox); nBox.after(...rows);
  rows[0].firstElementChild.textContent = tr("Show changes in this list"); rows[1].firstElementChild.textContent = tr("Include new court notices");
}
let nState = null, nSub = null, nErr = "", nBusy = false;
const nCan = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const nPhone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const nReg = nCan ? navigator.serviceWorker.register("/sw.js").catch(() => null) : Promise.resolve(null);
const nBytes = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const nDevice = () => {
  const u = navigator.userAgent, os = nPhone ? (/iPad|Mac/.test(u) ? "iPad" : "iPhone") : /Android/.test(u) ? "Android" : /Windows/.test(u) ? "Windows" : /Mac/.test(u) ? "Mac" : "Computer";
  return `${os}, ${/Edg/.test(u) ? "Edge" : /Firefox/.test(u) ? "Firefox" : /Chrome|CriOS/.test(u) ? "Chrome" : "Safari"}`;
};
async function nRpc(fn, args) { const { data, error } = await SUPA.rpc(fn, args); if (error) throw new Error(error.message); return data; }
async function nLoad() {
  nErr = "";
  if (!SUPA || !AUTH_TOKEN) nState = null;
  else try { nState = await nRpc("notify_get"); nSub = await (await nReg)?.pushManager.getSubscription() || null; } catch (e) { nState = null; nErr = e.message; }
  nDraw();
}
const nHere = () => !!(nSub && nState?.devices.some(d => nSub.endpoint.endsWith(d.tail)));
function nDraw() {
  const say = t => { nBox.innerHTML = `<h3>On this device</h3><p class="muted">${t}</p>`; };
  if (!AUTH_TOKEN) return say("Log in with your own email address to get notifications on this device.");
  if (!nState) return nErr ? say("Notifications could not be loaded. Close this panel and open it again.") : say("One moment…");
  const on = nHere(), blocked = nCan && Notification.permission === "denied";
  let top;
  if (!nCan) top = nPhone ? `<p>To get notifications on this iPhone or iPad:</p><ol><li>Tap Share</li><li>Tap Add to Home Screen</li><li>Open Djedovina from the Home Screen</li><li>Open the bell and turn them on</li></ol>` : `<p class="muted">This browser cannot receive notifications. Use Chrome, Edge, Firefox or Safari.</p>`;
  else if (blocked) top = `<p>${nBlocked()}</p>`;
  else top = on ? `<div class="nbtns"><button data-n="test" class="add">Send me a test</button><button data-n="off">Turn off for this device</button></div>` : `<button data-n="on" class="add">Turn on for this device</button>`;
  const opt = (v, set) => `<option value="${v}"${v === (set || "") ? " selected" : ""}>${v || "Off"}</option>`, hours = ["", ...Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, "0")}:${i % 2 ? "30" : "00"}`)];
  const pick = (k, set) => `<select data-n="${k}" aria-label="${{ digest_at: "Morning summary at" }[k]}">${hours.map(h => opt(h, set)).join("")}</select>`;
  const others = nState.devices.filter(d => !(nSub && nSub.endpoint.endsWith(d.tail)));
  nBox.innerHTML = `<h3>On this device</h3>${top}<p id="nSay" class="muted" role="status">${esc(nErr)}</p>` +
    (nState.devices.length ? `<h3>What to tell me about</h3>${N_KINDS.map(([k, t]) => `<label class="swrow"><span>${t}</span><input type="checkbox" class="sw" data-kind="${k}"${nState.off.includes(k) ? "" : " checked"}></label>`).join("")}
    <div class="swrow"><span>Morning summary at</span>${pick("digest_at", nState.digest_at)}</div>` : "") +
    (others.length ? `<h3>Other devices</h3>${others.map(d => `<div class="swrow"><span>${esc(d.device)} <span class="muted">${esc(d.since.slice(0, 10))}</span></span><button class="mini" data-n="drop" data-id="${+d.id}">Turn off</button></div>`).join("")}` : "") + `<h3>What is new</h3>`;
}
const nSay = t => { nErr = t; const p = document.getElementById("nSay"); if (p) p.textContent = t; };
async function nTurnOn() {
  if (!nState.key) return nSay("The sender is starting for the first time. Try again in five minutes.");
  if (await Notification.requestPermission() !== "granted") { nErr = ""; return nDraw(); }
  const reg = await nReg; if (!reg) throw new Error("the browser refused the background helper");
  await navigator.serviceWorker.ready;
  const old = await reg.pushManager.getSubscription(); if (old && !nHere()) await old.unsubscribe();
  const s = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: nBytes(nState.key) })).toJSON();
  await nRpc("push_on", { p_endpoint: s.endpoint, p_p256dh: s.keys.p256dh, p_auth: s.keys.auth, p_device: nDevice() });
  await nKeep(); await nLoad(); nSay("Notifications are on for this device ✓");
}
async function nTurnOff() {
  const s = nSub; await nRpc("push_off", { p_endpoint: s.endpoint }); await s.unsubscribe().catch(() => {});
  nSub = null; await nLoad(); nSay("Notifications are off for this device.");
}
const nKeep = () => nRpc("notify_save", { p_off: nState.off, p_digest_at: nState.digest_at || null, p_lang: LANG });
const nBlocked = () => tr(nPhone ? "Notifications are switched off for Djedovina. Open the iPhone Settings, Notifications, Djedovina, and allow them." :
  /Android/.test(navigator.userAgent) ? "Notifications are switched off for Djedovina. Open the phone's Settings, Apps, Djedovina (or your browser), Notifications, and allow them." :
  "This browser is blocking notifications from Djedovina. Allow them in the browser's settings for this site, then reload.");
// a phone answers with the receipt number that was inside the message; only that counts as arrived
async function nProof() {
  for (let i = 0; i < 4; i++) {
    await new Promise(r => setTimeout(r, 1500)); await nLoad();
    if (nState?.test?.received) return nSay(tr("Arrived. The device confirmed it at") + " " + new Date(nState.test.received).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " ✓");
  }
  nSay("Sent, but the device has not confirmed it yet.");
}
nBox.addEventListener("click", async e => {
  const b = e.target.closest("button[data-n]"); if (!b || nBusy) return;
  nBusy = true; b.disabled = true;
  try {
    if (b.dataset.n === "on") await nTurnOn();
    if (b.dataset.n === "off") await nTurnOff();
    if (b.dataset.n === "drop") { await nRpc("push_off", { p_endpoint: "", p_id: +b.dataset.id }); await nLoad(); }
    if (b.dataset.n === "test") { nSay("Lock your phone now. The test arrives in about 8 seconds."); const { data, error } = await SUPA.functions.invoke("notify", { body: {} }); if (error || !data?.sent) throw new Error("the test was not delivered"); await nProof(); }
  } catch (x) { nSay("That did not work: " + x.message); } finally { nBusy = false; b.disabled = false; }
});
nBox.addEventListener("change", async e => {
  const t = e.target;
  if (t.dataset.kind) nState.off = N_KINDS.map(k => k[0]).filter(k => k === t.dataset.kind ? !t.checked : nState.off.includes(k)); else nState[t.dataset.n] = t.value || null;
  try { await nKeep(); nSay("Saved ✓"); } catch (x) { nSay("That did not work: " + x.message); }
});
document.getElementById("bellBtn").addEventListener("click", () => { if (document.getElementById("alertsSide").classList.contains("open")) { nDraw(); nLoad(); navigator.clearAppBadge?.().catch(() => {}); } });
if (nCan) navigator.serviceWorker.addEventListener("message", e => { if (/^#\/[a-z]+(\/[\w.,-]+)?$/.test(e.data?.go || "")) { location.hash = e.data.go; if (booted) goRoute(); } });
// who did it, so that the person who did the work is not told about it
const workMark = () => { if (SUPA && AUTH_TOKEN) nRpc("work_mark").catch(() => {}); };
const apiBeforeMark = api;
api = async function (qs, key, signal) { const d = await apiBeforeMark(qs, key, signal); if (/(^|&)what=(add_prospect|set_stage)(&|$)/.test(qs)) workMark(); return d; };
async function nDisconnect() { // logging out also stops the messages to this device
  const work = (async () => { const x = await (await nReg)?.pushManager.getSubscription(); if (x && AUTH_TOKEN) { await nRpc("push_off", { p_endpoint: x.endpoint }); await x.unsubscribe(); } })().catch(() => {});
  await Promise.race([work, new Promise(r => setTimeout(r, 3000))]);
}
/* ---------- the card after log in: one thing at a time, and "Not now" holds until the next log in ---------- */
let nInstall = null, nVisit = "";
addEventListener("beforeinstallprompt", e => { nInstall = e; });
const nCard = document.createElement("div"); nCard.id = "notifyCard"; nCard.hidden = true; nCard.setAttribute("role", "region"); nCard.setAttribute("aria-label", "Notifications"); document.body.append(nCard);
const nStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
function nCardDraw() {
  const android = /Android/.test(navigator.userAgent), later = `<button data-c="later">Not now</button>`;
  let h;
  if (!nState?.key || nHere()) h = "";
  else if (nPhone && !nStandalone()) h = `<b>Put Djedovina on your Home Screen</b><p>Then it can tell you about court notices and deadlines, also when the phone is locked.</p><ol><li>Tap Share</li><li>Tap Add to Home Screen</li><li>Open Djedovina from the Home Screen</li></ol><div class="nbtns">${later}</div>`;
  else if (android && !nStandalone()) h = `<b>Install Djedovina first</b><p>Then it can tell you about court notices and deadlines, also when the phone is locked.</p>${nInstall ? "" : `<ol><li>Open the browser menu</li><li>Tap Install app or Add to Home screen</li><li>Open Djedovina from the Home Screen</li></ol>`}<div class="nbtns">${nInstall ? `<button data-c="install" class="add">Install</button>` : ""}${later}</div>`;
  else if (!nCan) h = "";
  else if (Notification.permission === "denied") h = `<b>Notifications are blocked</b><p>${nBlocked()}</p><div class="nbtns">${later}</div>`;
  else h = `<b>Get told about court notices and deadlines</b><p>Also when the phone is locked. You choose what in the bell.</p><div class="nbtns"><button data-c="on" class="add">Allow notifications</button>${later}</div>`;
  nCard.innerHTML = h; nCard.hidden = !h;
}
async function nCardStart() {
  const { data } = await SUPA.auth.getSession(); nVisit = data?.session?.user?.last_sign_in_at || "";
  let no = null; try { no = localStorage.getItem("dj-notify-later"); } catch (e) {}
  if (no !== null && no === nVisit) return;
  await nLoad(); nCardDraw();
}
nCard.addEventListener("click", async e => {
  const b = e.target.closest("button[data-c]"); if (!b) return;
  if (b.dataset.c === "later") { try { localStorage.setItem("dj-notify-later", nVisit); } catch (x) {} nCard.hidden = true; }
  if (b.dataset.c === "install") { nInstall.prompt(); nInstall = null; nCard.hidden = true; }
  if (b.dataset.c === "on") { b.disabled = true; try { await nTurnOn(); if (nHere()) toast(tr("Notifications are on for this device ✓")); } catch (x) { toast(tr("That did not work:") + " " + x.message, "bad"); } nCardDraw(); }
});
const nWait = setInterval(() => { if (SUPA && AUTH_TOKEN && booted) { clearInterval(nWait); nCardStart().catch(() => {}); } }, 700);
