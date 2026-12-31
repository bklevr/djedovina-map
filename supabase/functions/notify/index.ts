// Djedovina · sends notifications to phones and computers.
// Callers: the database timetable (secret header x-notify-cron, checked in the database, refused when none is stored)
// a signed-in, approved person asking for a test on their own devices, and a phone confirming a message with the
// receipt number that was inside it. Anyone else gets 401 or 403.
import { createClient } from "npm:@supabase/supabase-js@2.112.3";
import { newKeys, push } from "./webpush.js";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const HOME = "https://app.djedovina.com";
const ALLOWED = [HOME, "https://djedovina.com", "https://www.djedovina.com"];
const rpc = async (fn: string, args = {}) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(`${fn}: ${error.message}`); return data; };

async function sendDue() {
  let keys = await rpc("notify_keys");
  if (!keys?.private) { const k = await newKeys(); keys = await rpc("notify_keys", { p_public: k.public, p_private: k.private }); }
  const notes = await rpc("notify_claim");
  const done: unknown[] = [], gone: number[] = [], good: number[] = [], bad: number[] = [];
  const one = async (n: any) => {
    const res = await Promise.all((n.devices ?? []).map(async (d: any) => {
      let s = 0; try { s = await push(d, { title: n.title, body: n.body, url: n.url, tag: n.tag, lang: n.lang, r: n.receipt, urgent: true }, keys, HOME); } catch (_) { /* counted below */ }
      if (s >= 200 && s < 300) { good.push(d.id); return true; }
      (s === 404 || s === 410 ? gone : bad).push(d.id); return false;
    }));
    done.push({ email: n.email, ids: n.ids, ok: res.some(Boolean) });
  };
  for (let i = 0; i < notes.length; i += 10) await Promise.all(notes.slice(i, i + 10).map(one));
  if (notes.length) await rpc("notify_done", { p_done: done, p_gone: gone, p_ok: good, p_bad: bad });
  return { notes: notes.length, sent: good.length, failed: bad.length, removed: gone.length };
}
Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "", h: Record<string, string> = { "content-type": "application/json", vary: "origin" };
  if (ALLOWED.includes(origin)) Object.assign(h, { "access-control-allow-origin": origin, "access-control-allow-headers": "authorization, content-type, apikey, x-client-info", "access-control-allow-methods": "POST" });
  const say = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: h });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return say({ error: "not found" }, 404);
  try {
    const cron = req.headers.get("x-notify-cron");
    if (cron) return (await rpc("notify_is_cron", { p_secret: cron })) === true ? say(await sendDue()) : say({ error: "unauthorized" }, 401);
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) {
      const seen = String((await req.json().catch(() => null))?.seen ?? "");
      return /^[0-9a-f-]{36}$/.test(seen) && (await rpc("notify_seen", { p_receipt: seen })) === true ? say({ ok: true }) : say({ error: "unauthorized" }, 401);
    }
    const { data, error } = await db.auth.getUser(token), email = data?.user?.email?.toLowerCase();
    if (error || !email) return say({ error: "unauthorized" }, 401);
    const { data: ok, error: e2 } = await db.from("app_user").select("email").ilike("email", email.replace(/[\\%_]/g, "\\$&")).limit(1);
    if (e2 || !ok?.length) return say({ error: "not approved" }, 403);
    await rpc("notify_test", { p_email: email });
    await new Promise((r) => setTimeout(r, 8000));
    return say(await sendDue());
  } catch (e) { console.error(e); return say({ error: "the sender had a problem" }, 500); }
});
