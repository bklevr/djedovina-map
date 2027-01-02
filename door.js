/* The shared front door: one sign-in for the map app, Temelj Office and the briefings; English or Croatian.
   Who may see what is decided by the database, never here. */
const SB = window.supabase.createClient("https://zoojmmcdnyciadzktqnx.supabase.co", "sb_publishable_WBg0HcY2C_vj8JYfxa4wDQ_siiYMRGt");
let HR = false; try { HR = localStorage.getItem("dj-lang") === "hr"; } catch (e) {}
const T = (en, hr) => HR ? hr : en;
const L = o => o == null ? "" : typeof o === "object" ? (HR ? o.hr || o.en : o.en || o.hr) || "" : String(o);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = id => document.getElementById(id);
const day = d => d ? new Date(d).toLocaleDateString(HR ? "hr-HR" : "en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Zagreb" });
document.documentElement.lang = HR ? "hr" : "en";
let sayT; function say(t) { $("say").textContent = t; clearTimeout(sayT); sayT = setTimeout(() => { $("say").textContent = ""; }, 5000); }
const KNOWN = [[/not licensed|not marked as licensed/, "Zaključano: agencija nema upisano odobrenje", "Locked: the agency is not marked as licensed"], [/builder has not signed/, "Zaključano: graditelj nije potpisao ugovor", "Locked: the builder has not signed the agreement"],
  [/permit is not on file/, "Zaključano: nema konačne građevinske dozvole", "Locked: the final building permit is not on file"], [/yes to being contacted/, "Najprije upišite pristanak na kontakt", "First save their yes to being contacted"],
  [/choose a home first/, "Najprije odaberite stan", "Choose a home first"], [/one_per_home|duplicate key.*home/, "Taj je stan već zauzet", "That home is already taken by another client"], [/duplicate key/, "To već postoji", "That already exists"], [/not approved|permission denied|owner only/, "Nemate pristup", "You do not have access to this"]];
const plain = m => { const k = KNOWN.find(k => k[0].test(m)); return k ? T(k[2], k[1]) : m; };
async function rpc(fn, args) { const { data, error } = await SB.rpc(fn, args); if (error) throw new Error(plain(error.message)); return data; }
async function q(p) { const { data, error } = await p; if (error) throw new Error(plain(error.message)); return data; }
async function tryIt(f, done) { try { const r = await f(); if (done) say(done); return r; } catch (e) { say(plain(e.message)); return null; } }
function head(name, links) {
  document.querySelector("header.top").innerHTML = `<b>${esc(name)}</b>${links || ""}<span class="r"><button id="lang" lang="${HR ? "en" : "hr"}">${HR ? "English" : "Hrvatski"}</button><button id="out" hidden>${T("Log out", "Odjava")}</button></span>`;
  $("lang").onclick = () => { try { localStorage.setItem("dj-lang", HR ? "en" : "hr"); } catch (e) {} location.reload(); };
  $("out").onclick = async () => { await SB.auth.signOut({ scope: "local" }); location.reload(); };
}
async function enter(start) {
  const { data } = await SB.auth.getSession();
  if (data.session) { $("out").hidden = false; try { await start(); } catch (e) { $("main").innerHTML = `<div class="card"><h2>${T("This did not open", "Stranica se nije otvorila")}</h2><p>${esc(plain(e.message))}</p></div>`; } return; }
  $("main").innerHTML = `<form class="card" id="in" style="max-width:420px;margin:30px auto;width:100%"><h1 style="margin-bottom:14px">${T("Log in", "Prijava")}</h1>
    <label class="f">${T("Email", "E-pošta")}<input id="em" type="email" autocomplete="username" required></label><br>
    <label class="f">${T("Password", "Lozinka")}<input id="pw" type="password" autocomplete="current-password" required></label>
    <p class="bad small" id="err" role="alert" style="min-height:22px;margin-top:8px"></p><button class="go" style="width:100%">${T("Log in", "Prijava")}</button>
    <p class="small" style="margin:14px 0 0"><a href="/">${T("No password yet, or forgot it", "Još nemate lozinku ili ste je zaboravili")}</a></p></form>`;
  $("in").onsubmit = async e => {
    e.preventDefault(); $("err").textContent = "";
    const { error } = await SB.auth.signInWithPassword({ email: $("em").value.trim().toLowerCase(), password: $("pw").value });
    if (error) $("err").textContent = T("That email and password do not match.", "E-pošta i lozinka se ne podudaraju."); else location.reload();
  };
}
