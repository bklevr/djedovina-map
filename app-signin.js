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
