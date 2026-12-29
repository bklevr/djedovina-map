/* ---------- sign-in screen: say which address was refused, and why (26 Dec 2026) ----------
   "That email is not on the team list" did not show the address, so a wrong or auto-filled one
   looked like a fault in the app. */
const MAIL_LS = "dj-signin-email";
const mailBox = document.getElementById("mlEmail");
try { const m = localStorage.getItem(MAIL_LS); if (m && !mailBox.value) mailBox.value = m; } catch (e) {}
document.getElementById("mlForm").addEventListener("submit", () => {
  const m = mailBox.value.trim().toLowerCase();
  AUTH_ERR["Signups not allowed for otp"] = `${m} is not an approved address. Check the spelling, or use the other address you were approved with.`;
  AUTH_ERR[`Email address "${m}" not authorized`] = `${m} is approved, but the email service cannot reach it yet. The email setup has to be finished first.`;
  AUTH_ERR["email rate limit exceeded"] = AUTH_ERR["Email rate limit exceeded"] = "Two sign-in emails were already sent this hour. Use the newest one, or try again in an hour.";
}, true);
enterWithSession = async function (session) {
  if (!session) return false;
  AUTH_TOKEN = session.access_token;
  const who = session.user?.email || "This account";
  try {
    await api("what=status", "");
    KEY = ""; keyErr.textContent = "";
    try { localStorage.setItem(MAIL_LS, session.user?.email || ""); } catch (e) {}
    boot();
    return true;
  } catch (e) {
    keyErr.textContent = e.message === "unauthorized" ? `${who} is signed in, but is not an approved address for this map.`
      : `You are signed in as ${who}, but the data service did not answer (${e.message}). Reload the page to try again.`;
    return false;
  }
};

/* ---------- register, log in, reset the password (29 Dec 2026) ----------
   Who may register is decided by the server (hook_approved_signup), not here. */
const PW_MIN = 10;
const GATE_LEAD = { login: "Private map. Log in with your approved email address.", register: "Create your account. Only approved addresses can register.",
  forgot: "We email you a link to choose a new password.", link: "We email you a link that signs you in.", newpw: "Choose a new password." };
const GATE_FORM = { login: "pwForm", register: "regForm", forgot: "forgotForm", link: "mlForm", newpw: "newPwForm", sent: "gateSent" };
const gEl = id => document.getElementById(id);
let gateMode = "login";
function gateSay(msg, ok) { keyErr.textContent = msg || ""; keyErr.classList.toggle("ok", !!ok); }
function gateShow(mode) {
  const typed = ["pwEmail", "regEmail", "forgotEmail", "mlEmail"].map(i => gEl(i)).find(e => !e.closest("[hidden]") && e.value.trim())?.value.trim();
  gateMode = mode;
  for (const [m, id] of Object.entries(GATE_FORM)) gEl(id).hidden = m !== mode;
  otpForm.hidden = true;
  gEl("gateLead").textContent = GATE_LEAD[mode] || "";
  gEl("keyBox").hidden = mode !== "login";
  if (typed) for (const i of ["pwEmail", "regEmail", "forgotEmail", "mlEmail"]) gEl(i).value = typed;
  gateSay("");
  gEl(GATE_FORM[mode]).querySelector("input")?.focus();
}
gate.addEventListener("click", e => { const b = e.target.closest("[data-gate]"); if (b) gateShow(b.dataset.gate); });
function gateSent(msg) { gateShow("sent"); gEl("gateSentMsg").textContent = msg; }
try { gEl("pwEmail").value = localStorage.getItem(MAIL_LS) || ""; } catch (e) {}
function pwError(error, email) {
  const m = error?.message || String(error), c = error?.code || "";
  if (/address not approved/i.test(m)) return `${email} is not an approved address. Check the spelling, or ask the owner to add it under Settings, Team.`;
  if (c === "signup_disabled" || /signups not allowed/i.test(m)) return "New accounts are switched off at the moment.";
  if (c === "invalid_credentials" || /invalid login/i.test(m)) return "That email and password do not match. No account yet? Create one first, or reset your password.";
  if (c === "email_not_confirmed" || /not confirmed/i.test(m)) return `Confirm your address first: open the link we sent to ${email}.`;
  if (c === "email_address_not_authorized" || /not authorized/i.test(m)) return `${email} is approved, but the email service cannot reach it yet. The email setup has to be finished first.`;
  if (c === "over_email_send_rate_limit" || /rate limit|security purposes/i.test(m)) return "Too many emails were asked for. Use the newest one, or try again in an hour.";
  if (c === "same_password") return "That is your current password. Choose a different one.";
  if (c === "weak_password" || /weak|at least/i.test(m)) return `Choose a stronger password, ${PW_MIN} characters or more.`;
  return m;
}
const gateHome = q => location.origin + location.pathname + (q || "");
function gateForm(id, btn, run) {
  gEl(id).addEventListener("submit", async ev => {
    ev.preventDefault();
    if (!SUPA) return gateSay("The sign-in library did not load. Reload the page.");
    gEl(btn).disabled = true; gateSay("One moment…", true);
    try { await run(); } catch (e) { gateSay(pwError(e, "This address")); } finally { gEl(btn).disabled = false; }
  });
}
function twoPw(a, b) {
  const p = gEl(a).value;
  if (p.length < PW_MIN) { gateSay(`Use ${PW_MIN} characters or more.`); return null; }
  if (p !== gEl(b).value) { gateSay("The two passwords are not the same."); return null; }
  return p;
}
const mailOf = id => gEl(id).value.trim().toLowerCase();
gateForm("pwForm", "pwGo", async () => {
  const email = mailOf("pwEmail");
  const { data, error } = await SUPA.auth.signInWithPassword({ email, password: gEl("pwPass").value });
  if (error) return gateSay(pwError(error, email));
  gEl("pwPass").value = ""; gateSay(""); resetting = false;
  await enterWithSession(data.session);
});
gateForm("regForm", "regGo", async () => {
  const email = mailOf("regEmail"), password = twoPw("regPass", "regPass2");
  if (!password) return;
  const { data, error } = await SUPA.auth.signUp({ email, password, options: { emailRedirectTo: gateHome() } });
  if (error) return gateSay(pwError(error, email));
  gEl("regPass").value = gEl("regPass2").value = "";
  if (data.session) return void await enterWithSession(data.session);
  gateSent(`We sent a link to ${email}. Open it to confirm the address, and you are in. If nothing arrives, look in spam. If you already had an account, use "Forgot your password?" instead.`);
});
gateForm("forgotForm", "forgotGo", async () => {
  const email = mailOf("forgotEmail");
  const { error } = await SUPA.auth.resetPasswordForEmail(email, { redirectTo: gateHome("?newpassword=1") });
  if (error) return gateSay(pwError(error, email));
  gateSent(`If ${email} has an account, a reset link is on its way. Open it on this device. If nothing arrives, look in spam, or create an account first.`);
});
gateForm("newPwForm", "newPwGo", async () => {
  const password = twoPw("newPw", "newPw2");
  if (!password) return;
  const { error } = await SUPA.auth.updateUser({ password });
  if (error) return gateSay(pwError(error, "This address"));
  gEl("newPw").value = gEl("newPw2").value = "";
  resetting = false; history.replaceState(null, "", location.pathname);
  const { data } = await SUPA.auth.getSession();
  gateShow("login"); await enterWithSession(data.session);
});
gEl("newPwSkip").onclick = async () => {
  resetting = false; history.replaceState(null, "", location.pathname);
  const { data } = await SUPA.auth.getSession();
  gateShow("login"); await enterWithSession(data.session);
};
// a reset link signs the person in; ask for the new password before the map opens
let resetting = new URLSearchParams(location.search).has("newpassword");
if (resetting && /[#&]error=/.test(location.hash)) resetting = false;
const enterV25 = enterWithSession;
enterWithSession = async function (session) {
  if (session && resetting) { gate.style.display = "flex"; gateShow("newpw"); return true; }
  return enterV25(session);
};

/* ---------- Settings: change password, and the Team list for owners ---------- */
async function renderAccount(note) {
  const box = gEl("acctBox"); box.innerHTML = "";
  const { data } = SUPA ? await SUPA.auth.getSession() : { data: null };
  const me = data?.session?.user?.email; if (!me) return;
  const { data: team, error } = await SUPA.rpc("team_list");
  box.innerHTML = `<h2 style="margin-top:26px">Your account</h2><p class="muted" style="font-size:13px">Signed in as ${esc(me)}</p>
    <button data-acct="pw" style="margin-top:8px">Change password</button>` + (error ? "" :
    `<h2 style="margin-top:26px">Team</h2><p class="muted" style="font-size:13px">Only these addresses can register and log in.</p>` +
    team.map(t => `<div class="teamrow"><div><b>${esc(t.full_name || t.email)}</b><br>${esc(t.email)}<br><span class="muted">${t.role === "owner" ? "Owner" : "Member"}, ${t.last_sign_in ? "last in " + new Date(t.last_sign_in).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : t.registered ? "account ready, not used yet" : "not registered yet"}</span></div>${t.email === me ? "" : `<button data-acct="rm" data-e="${esc(t.email)}">Remove</button>`}</div>`).join("") +
    `<form id="teamForm"><input id="teamName" placeholder="Name" aria-label="Name"><input id="teamMail" type="email" placeholder="Email address" aria-label="Email address" required><button type="submit">Approve this address</button></form>`) +
    `<p class="muted" id="acctMsg" role="status" style="font-size:13px;margin-top:8px">${esc(note || "")}</p>`;
}
gEl("settingsBtn").addEventListener("click", () => { if (gEl("settingsSide").classList.contains("open")) renderAccount(); });
gEl("acctBox").addEventListener("click", async e => {
  const b = e.target.closest("[data-acct]"); if (!b) return;
  if (b.dataset.acct === "pw") { resetting = true; gate.style.display = "flex"; gateShow("newpw"); return; }
  if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Remove access?"; return; }
  const { error } = await SUPA.rpc("team_remove", { p_email: b.dataset.e });
  renderAccount(error ? error.message : `${b.dataset.e} can no longer open the map.`);
});
gEl("acctBox").addEventListener("submit", async e => {
  e.preventDefault();
  const m = gEl("teamMail").value.trim().toLowerCase();
  const { error } = await SUPA.rpc("team_add", { p_email: m, p_name: gEl("teamName").value });
  renderAccount(error ? error.message : `${m} is approved. They can create their account now.`);
});
