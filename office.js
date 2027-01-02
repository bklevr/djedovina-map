/* Temelj Office: an agency's own workspace. It shows only what the database gives to this agency.
   The team sees other agencies' progress as numbers, never their clients. */
let ME = null, B = [], HOMES = {}, C = [], tab = "clients", sel = null, LOG = [], editing = false;
const STEPS = [["New enquiry", "Novi upit"], ["Talked to", "Razgovor"], ["Shown", "Razgledano"], ["Home held", "Stan zadržan"], ["Reserved", "Rezervirano"], ["Contract", "Predugovor"], ["Payments", "Plaćanja"], ["Keys", "Ključevi"]];
const step = n => T(...STEPS[n - 1]);
const CHECKS = [
  [["Phone checked against the NE ZOVI register", "Broj provjeren u registru NE ZOVI"], ["Language and country noted", "Upisani jezik i država"]],
  [["Budget, and loan or cash, known", "Poznat budžet, kredit ili gotovina"], ["Right to buy checked for their country", "Provjereno smije li kupiti s obzirom na državljanstvo"]],
  [["Plans and price list sent", "Poslani nacrti i cjenik"], ["Plot visit done, visit form signed", "Obilazak obavljen, potvrda o razgledavanju potpisana"]],
  [["Identity check done", "Provjeren identitet"], ["Reservation agreement signed", "Potpisan ugovor o rezervaciji"]],
  [["Deposit arrived at the notary", "Kapara stigla javnom bilježniku"], ["Lawyer has approved the contract", "Odvjetnik odobrio ugovor"]],
  [["Preliminary contract signed at the notary", "Predugovor ovjeren kod javnog bilježnika"], ["Payment plan agreed", "Dogovoren plan plaćanja"]],
  [["All payments arrived", "Stigle sve uplate"], ["Home checked with the client, faults listed", "Stan pregledan s klijentom, popisani nedostaci"]],
  [["Ownership entered in the land registry", "Vlasništvo upisano u zemljišnu knjigu"], ["Keys and papers handed over", "Predani ključevi i dokumenti"]]];
const FACTS = { mandate: ["We have the mandate", "Imamo nalog"], wants_to_sell: ["Owner wants to sell", "Vlasnik želi prodati"], knows_owner: ["We know the owner", "Poznajemo vlasnika"], sold: ["Already sold", "Već prodano"], says_no: ["Owner says no", "Vlasnik ne prodaje"] };
const STATES = { free: ["Free", "Slobodno"], held: ["Held", "Zadržano"], reserved: ["Reserved", "Rezervirano"], sold: ["Contract", "Predugovor"] };
const money = x => x == null ? "—" : Number(x).toLocaleString(HR ? "hr-HR" : "en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const opt = (v, t, s) => `<option value="${esc(v)}"${String(v) === String(s ?? "") ? " selected" : ""}>${esc(t)}</option>`;
const cur = () => C.find(c => c.id === sel);
const homeName = c => { const h = (HOMES[c.building_id] || []).find(h => h.id === c.home_id); return h ? h.label : ""; };
async function load() {
  B = await q(SB.from("building").select("*").order("name"));
  HOMES = Object.fromEntries(await Promise.all(B.map(async b => [b.id, await rpc("office_homes", { p_building: b.id })])));
  C = ME.agency ? await q(SB.from("agency_client").select("*").order("updated_at", { ascending: false }).limit(1000)) : [];
}
async function pick(id) { sel = id; editing = false; LOG = id ? await q(SB.from("client_log").select("*").eq("client_id", id).order("at", { ascending: false }).limit(60)) : []; draw(); if (id) $("one")?.scrollIntoView({ block: "nearest" }); }
const TABS = () => [["clients", T("Clients", "Klijenti")], ["calls", T("Calls", "Pozivi")], ["homes", T("Buildings and homes", "Zgrade i stanovi")], ["plots", T("Plots", "Čestice")], ...(ME.team ? [["progress", T("All agencies", "Sve agencije")]] : [])];
async function draw() {
  const n = C.filter(c => !c.closed && c.contact_ok && c.next_on && c.next_on <= today()).length;
  $("main").innerHTML = `<div><h1>${esc(ME.agency?.name || "Temelj Office")}</h1><p class="soft" style="margin:4px 0 0">${T("Homes sold before they are built, from first enquiry to keys", "Prodaja stanova prije izgradnje, od prvog upita do ključeva")}</p></div>
    ${ME.agency && !ME.agency.licensed ? `<p class="note" style="margin:0">${T("The agency is not marked as licensed yet. You can collect enquiries and hold homes. Reservations stay locked.", "Agencija još nema upisano odobrenje. Možete prikupljati upite i zadržati stan. Rezervacije su zaključane.")}</p>` : ""}
    <div class="tabs" role="group">${TABS().map(([k, t]) => `<button data-tab="${k}" aria-pressed="${k === tab}">${t}${k === "calls" && n ? ` (${n})` : ""}</button>`).join("")}</div><div id="body" style="display:flex;flex-direction:column;gap:16px;min-width:0"></div>`;
  ({ clients, calls, homes, plots, progress })[tab]($("body"));
}
function form(c) {
  const f = (k, t, type = "text", max = 200) => `<div class="g"><label class="f">${t}<input name="${k}" type="${type}" maxlength="${max}" value="${esc(c[k] || "")}"${k === "name" ? " required" : ""}></label></div>`;
  return `<form class="card" id="cf"><h2>${c.id ? T("Edit client", "Uredi klijenta") : T("New client", "Novi klijent")}</h2><div class="row">${f("name", T("Name", "Ime"), "text", 120)}${f("phone", T("Phone", "Telefon"), "tel")}${f("email", T("Email", "E-pošta"), "email")}${f("lang", T("Language", "Jezik"))}${f("country", T("Citizen of", "Državljanstvo"))}${f("source", T("Came from", "Izvor"))}</div>
    <label class="f" style="margin-top:10px">${T("What they are looking for", "Što traže")}<input name="wants" maxlength="500" value="${esc(c.wants || "")}"></label>
    <div class="row" style="margin-top:10px"><div class="g"><label class="f">${T("Building", "Zgrada")}<select name="building_id">${opt("", T("Not chosen", "Nije odabrano"), c.building_id)}${B.filter(b => b.agency_id === ME.agency.id).map(b => opt(b.id, b.name, c.building_id)).join("")}</select></label></div>
    <div class="g"><label class="f">${T("Home", "Stan")}<select name="home_id" id="hs"></select></label></div></div>
    <label class="c" style="margin-top:12px"><input type="checkbox" name="contact_ok"${c.contact_ok ? " checked" : ""}><span>${T("They said yes to being contacted", "Pristali su da ih kontaktiramo")}</span></label>
    <div class="row"><button class="go">${T("Save", "Spremi")}</button><button type="button" id="cx">${T("Cancel", "Odustani")}</button></div></form>`;
}
function fillHomes(c) { const b = $("cf").elements.building_id.value; $("hs").innerHTML = opt("", T("Not chosen", "Nije odabrano"), c.home_id) + (HOMES[b] || []).filter(h => h.state === "free" || h.id === c.home_id).map(h => opt(h.id, [h.label, h.floor, h.size_m2 ? h.size_m2 + " m²" : ""].filter(Boolean).join(", "), c.home_id)).join(""); }
function clients(el) {
  if (!ME.agency) { el.innerHTML = `<p class="card">${T("You are not in an agency.", "Niste ni u jednoj agenciji.")}</p>`; return; }
  const c = cur(), open = C.filter(x => !x.closed), old = C.filter(x => x.closed);
  const card = x => `<button class="pc" data-c="${x.id}" aria-pressed="${x.id === sel}"><b>${esc(x.name)}</b><span class="small soft">${esc([homeName(x) || x.wants, x.next_step].filter(Boolean).join(" · ").slice(0, 80))}</span></button>`;
  el.innerHTML = `<div class="row"><button class="go" id="new">${T("New client", "Novi klijent")}</button></div>${editing ? form(c || {}) : ""}
    ${C.length ? `<div class="tw"><div class="board">${STEPS.map((_, i) => { const l = open.filter(x => x.step === i + 1); return `<section class="col"><h3><span>${i + 1}. ${step(i + 1)}</span><span class="soft">${l.length}</span></h3>${l.map(card).join("")}</section>`; }).join("")}</div></div>` : editing ? "" : `<p class="card soft">${T("No clients yet. Add the first person who asked us.", "Još nema klijenata. Dodajte prvu osobu koja nam se javila.")}</p>`}
    ${c && !editing ? one(c) : ""}${old.length ? `<details class="card"><summary style="cursor:pointer">${T("Closed", "Zatvoreno")} (${old.length})</summary><div style="margin-top:10px">${old.map(card).join("")}</div></details>` : ""}`;
  $("new").onclick = () => { sel = null; editing = true; draw(); $("cf").elements.name.focus(); };
  if (editing) {
    const base = c || {}; fillHomes(base); $("cf").elements.building_id.onchange = () => fillHomes(base); $("cx").onclick = () => { editing = false; draw(); };
    $("cf").onsubmit = async e => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); d.contact_ok = e.target.elements.contact_ok.checked; d.building_id ||= null; d.home_id ||= null;
      const r = await tryIt(() => q(c ? SB.from("agency_client").update(d).eq("id", c.id).select() : SB.from("agency_client").insert({ ...d, agency_id: ME.agency.id }).select()), T("Saved ✓", "Spremljeno ✓")); if (!r) return;
      await load(); await pick(r[0].id);
    };
  }
}
function one(c) {
  const ck = CHECKS[c.step - 1], all = ck.every((_, i) => c.checks[c.step + "-" + i]), mob = c.phone.replace(/[^\d+]/g, "");
  return `<section class="card" id="one"><div class="row" style="align-items:center"><h2 style="margin:0;flex:1 1 200px">${esc(c.name)}</h2><button id="ed">${T("Edit", "Uredi")}</button></div>
    <p class="soft" style="margin-top:6px">${esc([step(c.step), homeName(c), c.wants, c.lang, c.country, c.source].filter(Boolean).join(" · "))}</p>
    ${c.contact_ok ? `<div class="row">${mob ? `<a class="btn" href="tel:${esc(mob)}">${T("Call", "Nazovi")}</a>` : ""}${/^\+\d{8,}/.test(mob) ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${esc(mob.slice(1))}">WhatsApp</a>` : ""}${c.email ? `<a class="btn" href="mailto:${esc(encodeURIComponent(c.email).replace("%40", "@"))}">${T("Email", "E-pošta")}</a>` : ""}</div>` : `<p class="note">${T("No yes to contact on file. Do not call or write for sales.", "Nema pristanka na kontakt. Ne zovite i ne pišite radi prodaje.")}</p>`}
    <h3>${c.step < 8 ? T("Before moving to: ", "Prije koraka: ") + step(c.step + 1) : T("To close this sale", "Za kraj prodaje")}</h3>
    ${ck.map((t, i) => `<label class="c${c.checks[c.step + "-" + i] ? " on" : ""}"><input type="checkbox" data-k="${c.step}-${i}"${c.checks[c.step + "-" + i] ? " checked" : ""}><span>${T(...t)}</span></label>`).join("")}
    <div class="row">${c.closed ? `<button id="reopen">${T("Open again", "Ponovno otvori")}</button>` : `${c.step < 8 ? `<button class="go" id="fwd"${all ? "" : " disabled"}>${T("Move to ", "Prijeđi na: ")}${step(c.step + 1)}</button>` : ""}${c.step > 1 ? `<button id="bk">${T("One step back", "Korak natrag")}</button>` : ""}<button id="cl">${T("Close", "Zatvori")}</button>`}</div>
    <h3>${T("Next step", "Sljedeći korak")}</h3><div class="row"><div class="g" style="flex:2 1 220px"><input id="ns" maxlength="200" aria-label="${T("Next step", "Sljedeći korak")}" value="${esc(c.next_step)}"></div><div class="g" style="flex:1 1 150px"><input id="nd" type="date" aria-label="${T("On", "Dana")}" value="${esc(c.next_on || "")}"></div><button id="nsv">${T("Save", "Spremi")}</button></div>
    <h3>${T("History", "Povijest")}</h3><div class="row"><div class="g" style="flex:0 1 150px"><select id="lk" aria-label="${T("Kind", "Vrsta")}">${opt("note", T("Note", "Bilješka"))}${opt("call", T("Call", "Poziv"))}${opt("visit", T("Visit", "Obilazak"))}</select></div><div class="g"><input id="lt" maxlength="2000" aria-label="${T("What happened", "Što se dogodilo")}" placeholder="${T("What happened", "Što se dogodilo")}"></div><button id="la">${T("Add", "Dodaj")}</button></div>
    <ul>${LOG.map(l => `<li><span class="soft small">${day(l.at)}, ${esc(l.by_email.split("@")[0])}</span> ${esc(l.kind === "step" && HR ? l.body.replace(/^Added at step/, "Dodano na koraku").replace(/^Step (\d) to (\d)/, "Korak $1 → $2").replace(/^Closed at step/, "Zatvoreno na koraku").replace("Opened again", "Ponovno otvoreno") : l.body)}</li>`).join("")}</ul></section>`;
}
async function save(d, msg) { const id = sel, r = await tryIt(() => q(SB.from("agency_client").update(d).eq("id", id).select()), msg); await load(); await pick(id); return r; }
function calls(el) {
  const l = C.filter(c => !c.closed && c.next_on).sort((a, b) => a.next_on.localeCompare(b.next_on)), t = today();
  el.innerHTML = l.length ? l.map(c => `<div class="card"><div class="row" style="align-items:center"><div class="g"><b>${esc(c.name)}</b><div class="soft">${esc(c.next_step || step(c.step))}</div></div><span class="${c.next_on < t ? "bad" : "soft"}">${c.next_on === t ? T("today", "danas") : day(c.next_on)}</span>${c.contact_ok ? "" : `<span class="bad small">${T("No yes to contact", "Nema pristanka")}</span>`}<button data-c="${c.id}" data-go="1">${T("Open", "Otvori")}</button></div></div>`).join("") : `<p class="card soft">${T("Nothing planned. Give a client a next step with a date and it appears here.", "Ništa nije planirano. Klijentu upišite sljedeći korak s datumom i pojavit će se ovdje.")}</p>`;
}
function homes(el) {
  el.innerHTML = B.map(b => `<section class="card"><h2>${esc(b.name)}</h2><p class="soft">${esc(b.place)}</p><p class="small">${[[b.builder_signed, T("Builder has signed the agreement", "Graditelj je potpisao ugovor"), "builder_signed"], [b.permit_final, T("Final building permit on file", "Konačna građevinska dozvola na broju"), "permit_final"]].map(([v, t, k]) => ME.owner ? `<label class="c${v ? " on" : ""}"><input type="checkbox" data-b="${b.id}" data-f="${k}"${v ? " checked" : ""}><span>${t}</span></label>` : `<span>${v ? "✓" : "✗"} ${t}</span><br>`).join("")}</p>
    ${HOMES[b.id].length ? `<div class="tw"><table><thead><tr><th>${T("Home", "Stan")}</th><th>${T("Floor", "Kat")}</th><th>${T("Rooms", "Sobe")}</th><th>m²</th><th>${T("Price", "Cijena")}</th><th>${T("State", "Stanje")}</th>${ME.team ? "<th></th>" : ""}</tr></thead><tbody>${HOMES[b.id].map(h => `<tr><td><b>${esc(h.label)}</b></td><td>${esc(h.floor)}</td><td>${esc(h.rooms)}</td><td>${h.size_m2 ?? "—"}</td><td>${money(h.price_eur)}</td><td>${T(...STATES[h.state])}</td>${ME.team ? `<td><button class="link" data-hx="${h.id}">${T("Remove", "Ukloni")}</button></td>` : ""}</tr>`).join("")}</tbody></table></div>` : `<p class="soft">${T("No homes entered yet.", "Stanovi još nisu upisani.")}</p>`}
    ${ME.team ? `<details><summary style="cursor:pointer;min-height:36px">${T("Add a home", "Dodaj stan")}</summary><form data-hf="${b.id}"><div class="row">${[["label", T("Name, such as G1", "Oznaka, npr. G1"), "text"], ["floor", T("Floor", "Kat"), "text"], ["rooms", T("Rooms", "Sobe"), "text"], ["size_m2", "m²", "number"], ["price_eur", T("Price in euro", "Cijena u eurima"), "number"]].map(([k, t, y]) => `<div class="g" style="flex-basis:130px"><label class="f">${t}<input name="${k}" type="${y}" step="any" min="0"${k === "label" ? " required maxlength=40" : ""}></label></div>`).join("")}</div><button class="go" style="margin-top:10px">${T("Add", "Dodaj")}</button></form></details>` : ""}</section>`).join("") || `<p class="card soft">${T("No building has been given to your agency yet.", "Vašoj agenciji još nije dodijeljena zgrada.")}</p>`;
}
async function plots(el) {
  const l = await tryIt(() => q(SB.from("plot_note").select("*").order("at", { ascending: false }).limit(300))) || [], own = l.filter(x => x.agency_id === ME.agency?.id), others = l.filter(x => x.agency_id !== ME.agency?.id);
  const li = x => `<li style="margin-bottom:8px"><b>${esc([x.place, x.plot_no].filter(Boolean).join(" "))}</b>: ${T(...FACTS[x.fact])}${x.note ? ", " + esc(x.note) : ""} <span class="small soft">${day(x.at)}${x.agency_id === ME.agency?.id ? " · " + (x.shared ? T("shared", "podijeljeno") : T("only us", "samo mi")) : ""}</span></li>`;
  if (tab !== "plots") return;
  el.innerHTML = `${ME.agency ? `<form class="card" id="pf"><h2>${T("What do you know about a plot?", "Što znate o čestici?")}</h2><div class="row"><div class="g"><label class="f">${T("Place", "Mjesto")}<input name="place" maxlength="80" value="Klis"></label></div><div class="g"><label class="f">${T("Plot number", "Broj čestice")}<input name="plot_no" maxlength="40" required></label></div><div class="g"><label class="f">${T("What", "Što")}<select name="fact">${Object.entries(FACTS).map(([k, t]) => opt(k, T(...t))).join("")}</select></label></div></div>
    <label class="f" style="margin-top:10px">${T("Note, without private details of the owner", "Bilješka, bez osobnih podataka vlasnika")}<input name="note" maxlength="1000"></label><label class="c" style="margin-top:12px"><input type="checkbox" name="shared"><span>${T("Share with Djedovina", "Podijeli s Djedovinom")}</span></label><button class="go">${T("Save", "Spremi")}</button></form>` : ""}
    <section class="card"><h2>${T("Our notes", "Naše bilješke")}</h2>${own.length ? `<ul>${own.map(li).join("")}</ul>` : `<p class="soft">${T("None yet.", "Još ih nema.")}</p>`}</section>${ME.team ? `<section class="card"><h2>${T("Shared by partner agencies", "Podijelile partnerske agencije")}</h2>${others.length ? `<ul>${others.map(li).join("")}</ul>` : `<p class="soft">${T("None yet.", "Još ih nema.")}</p>`}</section>` : ""}`;
}
async function progress(el) {
  const l = await tryIt(() => rpc("office_progress")) || []; if (tab !== "progress") return;
  el.innerHTML = `<section class="card"><h2>${T("How sales are going", "Kako ide prodaja")}</h2><p class="soft">${T("Numbers only. The clients of a partner agency are not shown to us.", "Samo brojke. Klijente partnerske agencije ne vidimo.")}</p>${l.length ? `<div class="tw"><table><thead><tr><th>${T("Building", "Zgrada")}</th><th>${T("Agency", "Agencija")}</th><th>${T("Step", "Korak")}</th><th>${T("Clients", "Klijenti")}</th></tr></thead><tbody>${l.map(x => `<tr><td>${esc(x.building || "—")}</td><td>${esc(x.agency)}</td><td>${step(x.step)}</td><td>${x.clients}</td></tr>`).join("")}</tbody></table></div>` : `<p>${T("No clients yet.", "Još nema klijenata.")}</p>`}</section>`;
}
document.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return; const c = cur();
  if (b.dataset.tab) { tab = b.dataset.tab; editing = false; return draw(); }
  if (b.dataset.c) { if (b.dataset.go) tab = "clients"; return tryIt(() => pick(b.dataset.c)); }
  if (b.dataset.hx) { if (confirm(T("Remove this home from the list?", "Ukloniti stan s popisa?"))) { await tryIt(() => q(SB.from("building_home").delete().eq("id", b.dataset.hx).select()), T("Removed", "Uklonjeno")); await load(); draw(); } return; }
  if (!c) return;
  if (b.id === "ed") { editing = true; draw(); }
  if (b.id === "fwd") save({ step: c.step + 1 }, T("Moved ✓", "Premješteno ✓"));
  if (b.id === "bk") save({ step: c.step - 1 }, T("Moved back", "Vraćeno"));
  if (b.id === "cl") save({ closed: true }, T("Closed", "Zatvoreno")); if (b.id === "reopen") save({ closed: false }, T("Open again", "Ponovno otvoreno"));
  if (b.id === "nsv") save({ next_step: $("ns").value.trim(), next_on: $("nd").value || null }, T("Saved ✓", "Spremljeno ✓"));
  if (b.id === "la") { const t = $("lt").value.trim(); if (t && await tryIt(() => q(SB.from("client_log").insert({ client_id: c.id, kind: $("lk").value, body: t })).then(() => true))) pick(c.id); }
});
document.addEventListener("change", async e => {
  const t = e.target, c = cur();
  if (t.dataset.k && c) save({ checks: { ...c.checks, [t.dataset.k]: t.checked } });
  if (t.dataset.b) { await tryIt(() => q(SB.from("building").update({ [t.dataset.f]: t.checked }).eq("id", t.dataset.b).select()), T("Saved ✓", "Spremljeno ✓")); await load(); draw(); }
});
document.addEventListener("submit", async e => {
  const f = e.target;
  if (f.dataset.hf) { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); for (const k of ["size_m2", "price_eur"]) d[k] = d[k] ? +d[k] : null; if (await tryIt(() => q(SB.from("building_home").insert({ ...d, building_id: f.dataset.hf }).select()), T("Added ✓", "Dodano ✓"))) { await load(); draw(); } }
  if (f.id === "pf") { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); d.shared = f.elements.shared.checked; if (await tryIt(() => q(SB.from("plot_note").insert({ ...d, agency_id: ME.agency.id }).select()), T("Saved ✓", "Spremljeno ✓"))) draw(); }
});
enter(async () => {
  ME = await rpc("office_me"); await load();
  head("Temelj Office", (ME.team ? `<a href="/">${T("Map", "Karta")}</a>` : "") + `<a href="/learn">${T("Briefings", "Pregledi")}</a>`); $("out").hidden = false; draw();
});
head("Temelj Office");
