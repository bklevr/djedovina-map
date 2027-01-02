/* v26 shell: icons, the menu, light and dark, the phone bottom bar, folded page notes */
const ICONS = {
  bell: "M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0", chat: "M4 5h16v11H9l-5 4z", more: "M4 7h16M4 12h16M4 17h16",
  gear: "M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0", help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17h.01",
  scales: "M12 4v16M8 20h8M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z", refresh: "M20 11a8 8 0 1 0-2 6M20 5v6h-6", out: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
  moon: "M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10", search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4", close: "M6 6l12 12M18 6L6 18",
  filter: "M4 6h16M7 12h10M10 18h4", home: "M4 11l8-7 8 7v9H4zM10 20v-6h4v6", tag: "M4 4h8l8 8-8 8-8-8zM8 8h.01", join: "M4 4h9v9H4zM11 11h9v9h-9z",
  layers: "M12 4l9 5-9 5-9-5zM3 14l9 5 9-5", hash: "M9 4L7 20M17 4l-2 16M4 9h16M3 15h16", area: "M4 4h3M10.5 4h3M17 4h3v3M20 10.500v3M20 17v3h-3M13.500 20h-3M7 20H4v-3M4 13.500v-3M4 7V4",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3c3 3 3.500 6 3.500 9s-.5 6-3.500 9c-3-3-3.500-6-3.500-9s.5-6 3.500-9",
  today: "M5 6h14v14H5zM5 10h14M9 4v4M15 4v4", map: "M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14", people: "M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7M3 20c0-4 2.500-6 6-6s6 2 6 6M16 4.500a3.500 3.500 0 0 1 0 6M17.500 14.500c2.300.8 3.500 2.700 3.500 5.500", grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5M12 8h.01"
};
const ico = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
const byId = id => document.getElementById(id);
const withIcon = (id, icon, label) => { const b = byId(id), keep = b.querySelector("#bellN"); b.innerHTML = ico(icon) + (label ? `<span>${label}</span>` : ""); if (keep) b.append(keep); };
withIcon("bellBtn", "bell"); withIcon("askBtn", "chat", "Ask"); withIcon("moreBtn", "more"); withIcon("searchGo", "search");
withIcon("officeBtn", "people", "Temelj Office"); withIcon("learnBtn", "info", "Briefings"); byId("officeBtn").onclick = () => { location.href = "/office"; }; byId("learnBtn").onclick = () => { location.href = "/learn"; };
withIcon("helpBtn", "help", "Features and tour"); withIcon("settingsBtn", "gear", "Settings and team"); withIcon("noticesBtn", "scales", "Court notices");
withIcon("refreshBtn", "refresh", "Refresh data"); withIcon("lockBtn", "out", "Sign out");
for (const [id, i, l] of [["filtersBtn", "filter", "Filters"], ["zonesBtn", "home", "Buildable"], ["listBtn", "tag", "For sale"], ["siteBtn", "join", "Join into a site"], ["lblBtn", "hash", "Parcel numbers"], ["areaBtn", "area", "Select an area"]]) withIcon(id, i, l);
for (const b of document.querySelectorAll("#maptools button,.ib")) if (!b.getAttribute("aria-label")) b.setAttribute("aria-label", b.textContent.trim() || b.title);
// these two buttons are renamed by their own code: put the icon back each time
for (const [id, icon] of [["baseBtn", "layers"], ["filtersBtn", "filter"]]) {
  const fix = () => { const b = byId(id); if (!b.querySelector("svg")) { const t = b.textContent; b.innerHTML = ico(icon) + `<span>${esc(t)}</span>`; b.setAttribute("aria-label", t); } };
  fix(); new MutationObserver(fix).observe(byId(id), { childList: true });
}
// an advert photo that no longer exists leaves a clean "no photo" tile
document.addEventListener("error", e => { if (e.target.matches?.(".lpic img,.lpop img")) { const p = e.target.closest(".lpic"); e.target.remove(); if (p && !p.querySelector(".nop")) p.insertAdjacentHTML("afterbegin", '<span class="nop">No photo</span>'); } }, true);

/* English or Croatian */
for (const id of ["langBtn", "gateLang"]) {
  const l = LANG === "hr" ? "English" : "Hrvatski"; if (id === "langBtn") withIcon(id, "globe", l); else byId(id).textContent = l;
  byId(id).setAttribute("data-asis", ""); byId(id).lang = LANG === "hr" ? "en" : "hr"; byId(id).onclick = () => setLang(LANG === "hr" ? "en" : "hr");
}

/* light, dark, or whatever the device uses */
const THEMES = { auto: "Same as device", light: "Light", dark: "Dark" };
let theme = "auto"; try { theme = localStorage.getItem("dj-theme") || "auto"; } catch (e) {}
function setTheme(t) {
  theme = THEMES[t] ? t : "auto";
  if (theme === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme;
  withIcon("themeBtn", "moon", "Colours: " + THEMES[theme]);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(document.documentElement).getPropertyValue("--panel").trim());
}
setTheme(theme);
byId("themeBtn").onclick = e => { e.stopPropagation(); const k = Object.keys(THEMES); setTheme(k[(k.indexOf(theme) + 1) % 3]); try { localStorage.setItem("dj-theme", theme); } catch (x) {} };
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", () => setTheme(theme));

/* the menu closes after a choice, on every screen size, and says who is signed in */
byId("tools").addEventListener("click", e => { if (e.target.closest("button")) { byId("tools").classList.remove("open"); byId("moreBtn").setAttribute("aria-expanded", "false"); } });
byId("moreBtn").addEventListener("click", async () => { const s = SUPA ? (await SUPA.auth.getSession()).data.session : null; byId("whoami").textContent = s?.user?.email ? "Signed in as " + s.user.email : ""; });

/* side panels: a close button, and Escape */
const CLOSERS = { side: "noticesBtn", settingsSide: "settingsBtn", alertsSide: "bellBtn" };
for (const [panel, btn] of Object.entries(CLOSERS)) {
  const x = document.createElement("button"); x.className = "ib asclose"; x.innerHTML = ico("close"); x.setAttribute("aria-label", "Close");
  x.onclick = () => { byId(panel).classList.remove("open"); byId(btn).classList.remove("on"); byId(btn).focus?.(); if (map) map.resize(); };
  byId(panel).prepend(x);
}
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  byId("tools").classList.remove("open"); vtabs.classList.remove("open");
  for (const p of Object.keys(CLOSERS)) if (byId(p).classList.contains("open")) byId(p).querySelector(".asclose").click();
});

/* the long page notes fold behind one line */
for (const p of document.querySelectorAll(".oview > .sub")) {
  const d = document.createElement("details"); d.className = "about"; d.innerHTML = `<summary>${ico("info")} How this page works</summary>`;
  p.replaceWith(d); d.append(p);
}

/* phone bottom bar */
const BAR = [["today", "today", "Today"], ["map", "map", "Map"], ["listings", "tag", "For sale"], ["contacts", "people", "Contacts"], ["", "grid", "More"]];
const bar = document.createElement("nav"); bar.id = "bottombar"; bar.setAttribute("aria-label", "Main pages");
bar.innerHTML = BAR.map(([v, i, l]) => `<button data-bv="${v}">${ico(i)}<span>${l}</span></button>`).join("");
document.querySelector("main").after(bar);
bar.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; e.stopPropagation();
  if (b.dataset.bv) { vtabs.classList.remove("open"); setView(b.dataset.bv); } else vtabs.classList.toggle("open");
  b.setAttribute("aria-expanded", String(vtabs.classList.contains("open")));
});
document.addEventListener("click", () => vtabs.classList.remove("open"));
const paintBar = () => { const v = document.body.dataset.view, hit = BAR.some(b => b[0] && b[0] === v); for (const b of bar.children) b.classList.toggle("on", b.dataset.bv ? b.dataset.bv === v : !hit); };
new MutationObserver(paintBar).observe(document.body, { attributes: true, attributeFilter: ["data-view"] }); paintBar();
// opening any page closes a side panel that would cover it
const setViewShell = setView;
setView = function (v) { for (const p of Object.keys(CLOSERS)) { byId(p).classList.remove("open"); byId(CLOSERS[p]).classList.remove("on"); } setViewShell(v); };
